const fs = require('fs');
const path = require('path');
const AncientMetallurgy = require('./public/metallurgy.js');
const { initDB, saveForgingParams, saveSteelSnapshot, getAllSnapshots, deleteSnapshot } = require('./database.js');

const testResults = {
    totalTests: 0,
    passedTests: 0,
    failedTests: 0,
    failures: []
};

function assert(condition, testName, message) {
    testResults.totalTests++;
    if (condition) {
        testResults.passedTests++;
        console.log(`  ✅ ${testName}`);
    } else {
        testResults.failedTests++;
        testResults.failures.push({ testName, message });
        console.log(`  ❌ ${testName}`);
        console.log(`     失败原因: ${message}`);
    }
}

function logSection(title) {
    console.log(`\n${'='.repeat(60)}`);
    console.log(`  ${title}`);
    console.log(`${'='.repeat(60)}`);
}

async function test1_FrameworkStructure() {
    logSection('测试1: 冶金框架结构验证');

    console.log('\n  框架导出对象:');
    console.log('    - CarbonDiffusionModel:', typeof AncientMetallurgy.CarbonDiffusionModel);
    console.log('    - InclusionRefinementModel:', typeof AncientMetallurgy.InclusionRefinementModel);
    console.log('    - CrackPropagationModel:', typeof AncientMetallurgy.CrackPropagationModel);
    console.log('    - MechanicalProperties:', typeof AncientMetallurgy.MechanicalProperties);
    console.log('    - ForgingHistory:', typeof AncientMetallurgy.ForgingHistory);
    console.log('    - AncientSteelForging:', typeof AncientMetallurgy.AncientSteelForging);
    console.log('    - createForging:', typeof AncientMetallurgy.createForging);

    assert(typeof AncientMetallurgy.CarbonDiffusionModel === 'function', 'CarbonDiffusionModel 类存在',
        '类未定义');

    assert(typeof AncientMetallurgy.InclusionRefinementModel === 'function', 'InclusionRefinementModel 类存在',
        '类未定义');

    assert(typeof AncientMetallurgy.CrackPropagationModel === 'function', 'CrackPropagationModel 类存在',
        '类未定义');

    assert(typeof AncientMetallurgy.MechanicalProperties === 'function', 'MechanicalProperties 类存在',
        '类未定义');

    assert(typeof AncientMetallurgy.ForgingHistory === 'function', 'ForgingHistory 类存在',
        '类未定义');

    assert(typeof AncientMetallurgy.AncientSteelForging === 'function', 'AncientSteelForging 类存在',
        '类未定义');

    assert(typeof AncientMetallurgy.createForging === 'function', 'createForging 工厂方法存在',
        '方法未定义');

    const forging = AncientMetallurgy.createForging({ initialCarbon: 0.6, forgingTemp: 900 });
    assert(forging instanceof AncientMetallurgy.AncientSteelForging, 'createForging 返回 AncientSteelForging 实例',
        '返回类型错误');

    const state = forging.getState();
    assert(state.layers.length > 0, '初始层数 > 0', `层数=${state.layers.length}`);
    assert(state.purity === 0, '初始纯净度为 0', `纯净度=${state.purity}`);
    assert(state.crackDamage === 0, '初始裂纹损伤为 0', `裂纹=${state.crackDamage}`);
}

async function test2_CarbonDiffusion() {
    logSection('测试2: 碳扩散模型验证');

    const model = new AncientMetallurgy.CarbonDiffusionModel();

    const D900 = model.calculateDiffusionCoefficient(900);
    const D700 = model.calculateDiffusionCoefficient(700);
    console.log(`\n  扩散系数:`);
    console.log(`    900°C: ${D900.toExponential(2)}`);
    console.log(`    700°C: ${D700.toExponential(2)}`);

    assert(D900 > D700, '高温扩散系数 > 低温扩散系数',
        `900°C=${D900.toExponential(2)}, 700°C=${D700.toExponential(2)}`);

    const layers = [0.4, 0.8, 0.4, 0.8];
    const diffused = model.diffuse(layers, 900, 0.1);
    console.log(`\n  扩散前后碳分布:`);
    console.log(`    扩散前: ${layers.map(c => c.toFixed(2)).join(', ')}`);
    console.log(`    扩散后: ${diffused.map(c => c.toFixed(2)).join(', ')}`);

    assert(diffused.length === layers.length, '扩散后层数不变',
        `扩散前=${layers.length}, 扩散后=${diffused.length}`);

    const diffused2 = model.diffuse(diffused, 900, 0.5);
    const variance = layers.reduce((a, b) => a + Math.pow(b - 0.6, 2), 0) / layers.length;
    const variance2 = diffused2.reduce((a, b) => a + Math.pow(b - 0.6, 2), 0) / diffused2.length;
    console.log(`    初始方差: ${variance.toFixed(4)}`);
    console.log(`    扩散后方差: ${variance2.toFixed(4)}`);

    assert(variance2 < variance, '扩散后方差减小（均匀化）',
        `初始=${variance.toFixed(4)}, 扩散后=${variance2.toFixed(4)}`);

    const folded = model.foldAndDiffuse(layers, 900);
    console.log(`\n  折叠+扩散后层数: ${folded.length}`);
    assert(folded.length > layers.length, '折叠后层数增加',
        `折叠前=${layers.length}, 折叠后=${folded.length}`);

    const stats = model.calculateStats(layers);
    console.log(`\n  碳分布统计:`);
    console.log(`    均值: ${stats.avg}`);
    console.log(`    标准差: ${stats.stdDev}`);
    console.log(`    均匀度: ${stats.uniformity}%`);

    assert(parseFloat(stats.avg) > 0, '碳分布统计有效', `均值=${stats.avg}`);
}

async function test3_InclusionRefinement() {
    logSection('测试3: 夹杂细化模型验证');

    const model = new AncientMetallurgy.InclusionRefinementModel();

    let inclusion = 1.0;
    const results = [];

    for (let i = 0; i < 20; i++) {
        inclusion = model.refineOnHammer(inclusion, 900);
        results.push(inclusion);
    }

    console.log(`\n  锻打20次后夹杂浓度变化:`);
    console.log(`    初始: 100.0%`);
    console.log(`    20次后: ${(inclusion * 100).toFixed(1)}%`);

    assert(inclusion < 0.5, '20次锻打后夹杂浓度 < 50%',
        `夹杂=${(inclusion * 100).toFixed(1)}%`);

    const purity = model.calculatePurity(inclusion);
    console.log(`    纯净度: ${purity.toFixed(1)}%`);
    assert(purity > 50, '纯净度 > 50%', `纯净度=${purity.toFixed(1)}%`);

    const level = model.getPurityLevel(purity);
    console.log(`    纯度等级: ${level}`);
    assert(typeof level === 'string', '纯度等级有效', `等级=${level}`);

    let inclusionHot = 1.0;
    let inclusionCold = 1.0;
    for (let i = 0; i < 10; i++) {
        inclusionHot = model.refineOnHammer(inclusionHot, 1000);
        inclusionCold = model.refineOnHammer(inclusionCold, 600);
    }
    console.log(`\n  温度影响验证:`);
    console.log(`    1000°C锻打10次后夹杂: ${(inclusionHot * 100).toFixed(1)}%`);
    console.log(`    600°C锻打10次后夹杂: ${(inclusionCold * 100).toFixed(1)}%`);

    assert(inclusionHot < inclusionCold, '高温锻打夹杂细化效果更好',
        `高温=${(inclusionHot * 100).toFixed(1)}%, 低温=${(inclusionCold * 100).toFixed(1)}%`);
}

async function test4_CrackPropagation() {
    logSection('测试4: 裂纹扩展模型验证');

    const model = new AncientMetallurgy.CrackPropagationModel();

    assert(model.isBrittle(600) === true, '600°C 为脆性状态', '应为脆性');
    assert(model.isBrittle(700) === false, '700°C 不为脆性状态', '应为非脆性');
    assert(model.isBrittle(800) === false, '800°C 不为脆性状态', '应为非脆性');

    const resultHot = model.propagateCracks(0, 900);
    assert(resultHot.damage === 0, '900°C锻打无裂纹', `裂纹=${resultHot.damage}`);
    assert(resultHot.newCracks === 0, '900°C无新裂纹', `新裂纹=${resultHot.newCracks}`);

    const resultCold = model.propagateCracks(0, 500, 0.5);
    console.log(`\n  500°C裂纹扩展:`);
    console.log(`    裂纹损伤: ${resultCold.damage.toFixed(1)}%`);
    console.log(`    新裂纹数: ${resultCold.newCracks}`);

    assert(resultCold.damage > 0, '500°C锻打产生裂纹', `裂纹=${resultCold.damage}`);
    assert(resultCold.newCracks > 0, '500°C产生新裂纹图形', `新裂纹=${resultCold.newCracks}`);

    if (resultCold.generateCrack) {
        const crack = resultCold.generateCrack();
        console.log(`    裂纹示例: x=${crack.x.toFixed(0)}, y=${crack.y.toFixed(0)}, length=${crack.length.toFixed(1)}`);
        assert(typeof crack.x === 'number', '裂纹图形坐标有效', `x=${crack.x}`);
    }

    const level = model.getDamageLevel(resultCold.damage);
    console.log(`    损伤等级: ${level}`);

    const warning = model.getWarningMessage(30);
    console.log(`    30%损伤警告: ${warning}`);
    assert(typeof warning === 'string', '警告消息有效', `警告=${warning}`);
}

async function test5_MechanicalProperties() {
    logSection('测试5: 力学性能模型验证');

    const mechModel = new AncientMetallurgy.MechanicalProperties();
    const carbonModel = new AncientMetallurgy.CarbonDiffusionModel();
    const layers = [0.5, 0.7, 0.5, 0.7, 0.6];
    const carbonStats = carbonModel.calculateStats(layers);

    const propsPureNoCrack = mechModel.calculate(layers, carbonStats, 95, 0);
    const propsImpureNoCrack = mechModel.calculate(layers, carbonStats, 50, 0);
    const propsPureCracked = mechModel.calculate(layers, carbonStats, 95, 30);

    console.log(`\n  力学性能对比:`);
    console.log(`    高纯净无裂纹: 强度=${propsPureNoCrack.strength}, 硬度=${propsPureNoCrack.hardness}, 韧性=${propsPureNoCrack.toughness}`);
    console.log(`    低纯净无裂纹: 强度=${propsImpureNoCrack.strength}, 硬度=${propsImpureNoCrack.hardness}, 韧性=${propsImpureNoCrack.toughness}`);
    console.log(`    高纯净有裂纹: 强度=${propsPureCracked.strength}, 硬度=${propsPureCracked.hardness}, 韧性=${propsPureCracked.toughness}`);

    assert(propsPureNoCrack.strength > propsImpureNoCrack.strength, '高纯净强度 > 低纯净强度',
        `高纯净=${propsPureNoCrack.strength}, 低纯净=${propsImpureNoCrack.strength}`);

    assert(propsPureNoCrack.strength > propsPureCracked.strength, '无裂纹强度 > 有裂纹强度',
        `无裂纹=${propsPureNoCrack.strength}, 有裂纹=${propsPureCracked.strength}`);

    const grade = mechModel.getGrade(propsPureNoCrack.quality);
    console.log(`\n  品质等级: ${grade}`);
    assert(typeof grade === 'string', '品质等级有效', `等级=${grade}`);
}

async function test6_ForgingHistory() {
    logSection('测试6: 锻造历史记录验证');

    const forging = AncientMetallurgy.createForging({ 
        initialCarbon: [0.4, 0.8], 
        forgingTemp: 900 
    });

    forging.recordHistory();

    for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 5; j++) {
            forging.hammer();
        }
        forging.fold();
        forging.recordHistory();
    }

    const history = forging.getHistory();
    console.log(`\n  历史记录数: ${history.records.length}`);
    assert(history.records.length >= 4, '至少4条历史记录', `记录数=${history.records.length}`);

    const strengthHistory = history.getStrengthHistory();
    console.log(`  强度历史记录: ${strengthHistory.length} 条`);
    assert(strengthHistory.length >= 4, '强度历史有效', `记录数=${strengthHistory.length}`);
    assert(typeof strengthHistory[0].strength === 'number', '强度数据有效', `强度=${strengthHistory[0].strength}`);

    const carbonHistory = history.getCarbonHistory();
    console.log(`  碳分布历史记录: ${carbonHistory.length} 条`);
    assert(carbonHistory.length >= 4, '碳分布历史有效', `记录数=${carbonHistory.length}`);
    assert(Array.isArray(carbonHistory[0].distribution), '碳分布数组有效', `类型=${typeof carbonHistory[0].distribution}`);

    const purityHistory = history.getPurityHistory();
    console.log(`  纯净度历史记录: ${purityHistory.length} 条`);
    assert(purityHistory.length >= 4, '纯净度历史有效', `记录数=${purityHistory.length}`);

    const byFold = history.getByFold(2);
    console.log(`  第2次折叠记录数: ${byFold.length}`);

    const lastRecord = history.getLast();
    console.log(`  最后记录: 折叠=${lastRecord.foldIndex}, 强度=${lastRecord.mechanicalProps.strength}`);
    assert(lastRecord.foldIndex === 3, '最后记录折叠索引正确', `索引=${lastRecord.foldIndex}`);

    const exported = history.exportJSON();
    console.log(`  导出数据包含记录: ${exported.recordCount} 条`);
    assert(exported.recordCount === history.records.length, '导出数据完整', 
        `导出=${exported.recordCount}, 实际=${history.records.length}`);

    console.log(`\n  强度变化曲线:`);
    strengthHistory.forEach((h, i) => {
        console.log(`    [${i}] 折叠${h.fold}: 强度=${h.strength}`);
    });

    const firstStrength = strengthHistory[0].strength;
    const lastStrength = strengthHistory[strengthHistory.length - 1].strength;
    assert(lastStrength > firstStrength, '强度随锻打次数增加',
        `初始=${firstStrength}, 最终=${lastStrength}`);
}

async function test7_AncientSteelForging() {
    logSection('测试7: 百炼钢锻造集成验证');

    const forging = AncientMetallurgy.createForging({ 
        initialCarbon: [0.4, 0.8, 0.5, 0.7, 0.6], 
        forgingTemp: 900 
    });

    const initialState = forging.getState();
    console.log(`\n  初始状态:`);
    console.log(`    层数: ${initialState.layerCount}`);
    console.log(`    温度: ${initialState.steelTemperature}°C`);
    console.log(`    纯净度: ${initialState.purity.toFixed(1)}%`);
    console.log(`    脆性: ${initialState.isBrittle}`);

    assert(initialState.layerCount === 5, '初始层数正确', `层数=${initialState.layerCount}`);
    assert(initialState.steelTemperature === 900, '初始温度正确', `温度=${initialState.steelTemperature}`);
    assert(initialState.isBrittle === false, '初始非脆性', `脆性=${initialState.isBrittle}`);

    for (let i = 0; i < 5; i++) {
        forging.hammer();
    }
    const afterHammer = forging.getState();
    console.log(`\n  5次锻打后:`);
    console.log(`    锻打次数: ${afterHammer.hammerCount}`);
    console.log(`    纯净度: ${afterHammer.purity.toFixed(1)}%`);

    assert(afterHammer.hammerCount === 5, '锻打计数正确', `次数=${afterHammer.hammerCount}`);
    assert(afterHammer.purity > 0, '锻打后纯净度提升', `纯净度=${afterHammer.purity}`);

    forging.fold();
    const afterFold = forging.getState();
    console.log(`\n  1次折叠后:`);
    console.log(`    折叠次数: ${afterFold.currentFolds}`);
    console.log(`    层数: ${afterFold.layerCount}`);

    assert(afterFold.currentFolds === 1, '折叠计数正确', `次数=${afterFold.currentFolds}`);
    assert(afterFold.layerCount > initialState.layerCount, '折叠后层数增加', 
        `折叠前=${initialState.layerCount}, 折叠后=${afterFold.layerCount}`);

    forging.heatTo(600);
    const cooled = forging.getState();
    console.log(`\n  冷却至 600°C:`);
    console.log(`    温度: ${cooled.steelTemperature}°C`);
    console.log(`    脆性: ${cooled.isBrittle}`);
    assert(cooled.isBrittle === true, '600°C为脆性状态', `脆性=${cooled.isBrittle}`);

    for (let i = 0; i < 10; i++) {
        forging.hammer();
    }
    const cracked = forging.getState();
    console.log(`  低温锻打10次后裂纹: ${cracked.crackDamage.toFixed(1)}%`);
    assert(cracked.crackDamage > 0, '低温锻打产生裂纹', `裂纹=${cracked.crackDamage}`);

    const comments = forging.generateQualityComment();
    console.log(`\n  质量评价:`);
    comments.forEach(c => console.log(`    ${c}`));
    assert(Array.isArray(comments), '质量评价有效', `类型=${typeof comments}`);

    const mechProps = forging.getMechanicalProperties();
    console.log(`\n  最终力学性能:`);
    console.log(`    强度: ${mechProps.strength}`);
    console.log(`    硬度: ${mechProps.hardness}`);
    console.log(`    韧性: ${mechProps.toughness}`);
    console.log(`    品质: ${mechProps.quality}`);
    assert(typeof mechProps.strength === 'number', '力学性能计算有效', `强度=${mechProps.strength}`);

    forging.reset();
    const resetState = forging.getState();
    console.log(`\n  重置后状态:`);
    console.log(`    层数: ${resetState.layerCount}`);
    console.log(`    纯净度: ${resetState.purity.toFixed(1)}%`);
    console.log(`    裂纹: ${resetState.crackDamage.toFixed(1)}%`);
    assert(resetState.crackDamage === 0, '重置后裂纹为0', `裂纹=${resetState.crackDamage}`);
}

async function test8_DatabaseCarbonData() {
    logSection('测试8: 后端钢材数据碳分布验证');

    await initDB();

    const forging = AncientMetallurgy.createForging({ initialCarbon: 0.6, forgingTemp: 900 });
    for (let i = 0; i < 15; i++) forging.hammer();
    forging.fold();
    const state = forging.getState();

    console.log(`\n  正在插入测试数据...`);
    const paramId = await saveForgingParams(5, 900);

    const carbonStats = forging.getCarbonStats();
    const snapshot = {
        layerCount: state.layerCount,
        carbonDistribution: state.layers,
        hardness: state.mechanicalProps.hardness,
        toughness: state.mechanicalProps.toughness,
        strength: state.mechanicalProps.strength,
        avgCarbon: state.mechanicalProps.avgCarbon,
        carbonUniformity: state.mechanicalProps.uniformity,
        inclusionConcentration: state.inclusionConcentration,
        crackDamage: state.crackDamage,
        purity: state.purity,
        forgingTemp: state.steelTemperature,
        foldCount: 5,
        currentFolds: state.currentFolds,
        hammerCount: state.hammerCount,
        carbonStats: carbonStats
    };

    const snapshotId = await saveSteelSnapshot(paramId, snapshot);
    console.log(`  已保存快照 ID: ${snapshotId}`);

    const snapshots = await getAllSnapshots(5);
    const savedSnapshot = snapshots.find(s => s.id === snapshotId);

    assert(savedSnapshot !== undefined, '快照成功保存到数据库', '未找到保存的快照');

    if (savedSnapshot) {
        console.log('\n  数据库字段检查:');
        console.log(`    carbon_distribution: ${Array.isArray(savedSnapshot.carbon_distribution) ? '数组' : typeof savedSnapshot.carbon_distribution}`);
        console.log(`    碳分布长度: ${savedSnapshot.carbon_distribution?.length || 0}`);
        console.log(`    inclusion_concentration: ${savedSnapshot.inclusion_concentration}`);
        console.log(`    crack_damage: ${savedSnapshot.crack_damage}`);
        console.log(`    purity: ${savedSnapshot.purity}`);
        console.log(`    carbon_stats: ${savedSnapshot.carbon_stats ? '存在' : '缺失'}`);

        assert(Array.isArray(savedSnapshot.carbon_distribution), 'carbon_distribution 是数组类型', 
            `实际类型: ${typeof savedSnapshot.carbon_distribution}`);

        assert(savedSnapshot.carbon_distribution.length === snapshot.carbonDistribution.length, '碳分布数组长度正确', 
            `实际长度=${savedSnapshot.carbon_distribution.length}, 预期=${snapshot.carbonDistribution.length}`);

        const firstCarbon = savedSnapshot.carbon_distribution[0];
        assert(typeof firstCarbon === 'number' && !isNaN(firstCarbon), '碳分布元素是有效数字', 
            `第一个元素: ${firstCarbon} (${typeof firstCarbon})`);

        assert(savedSnapshot.inclusion_concentration !== undefined && savedSnapshot.inclusion_concentration !== null, 
            'inclusion_concentration 字段存在', `值: ${savedSnapshot.inclusion_concentration}`);

        assert(savedSnapshot.crack_damage !== undefined && savedSnapshot.crack_damage !== null, 
            'crack_damage 字段存在', `值: ${savedSnapshot.crack_damage}`);

        assert(savedSnapshot.purity !== undefined && savedSnapshot.purity !== null, 
            'purity 字段存在', `值: ${savedSnapshot.purity}`);

        assert(savedSnapshot.carbon_stats !== null, 
            'carbon_stats 字段存在', `值: ${savedSnapshot.carbon_stats}`);

        await deleteSnapshot(snapshotId);
        console.log('\n  测试数据已清理');
    }
}

async function runAllTests() {
    console.log('\n' + '╔'.repeat(60));
    console.log('║           古代冶金框架 - 自动化测试套件                      ║');
    console.log('╚'.repeat(60));
    console.log(`  测试时间: ${new Date().toLocaleString()}`);

    try { await test1_FrameworkStructure(); } catch (e) {
        console.log('  ❌ 测试1执行失败:', e.message);
        testResults.failures.push({ testName: '测试1执行', message: e.message });
        testResults.totalTests++;
        testResults.failedTests++;
    }

    try { await test2_CarbonDiffusion(); } catch (e) {
        console.log('  ❌ 测试2执行失败:', e.message);
        testResults.failures.push({ testName: '测试2执行', message: e.message });
        testResults.totalTests++;
        testResults.failedTests++;
    }

    try { await test3_InclusionRefinement(); } catch (e) {
        console.log('  ❌ 测试3执行失败:', e.message);
        testResults.failures.push({ testName: '测试3执行', message: e.message });
        testResults.totalTests++;
        testResults.failedTests++;
    }

    try { await test4_CrackPropagation(); } catch (e) {
        console.log('  ❌ 测试4执行失败:', e.message);
        testResults.failures.push({ testName: '测试4执行', message: e.message });
        testResults.totalTests++;
        testResults.failedTests++;
    }

    try { await test5_MechanicalProperties(); } catch (e) {
        console.log('  ❌ 测试5执行失败:', e.message);
        testResults.failures.push({ testName: '测试5执行', message: e.message });
        testResults.totalTests++;
        testResults.failedTests++;
    }

    try { await test6_ForgingHistory(); } catch (e) {
        console.log('  ❌ 测试6执行失败:', e.message);
        console.log(e.stack);
        testResults.failures.push({ testName: '测试6执行', message: e.message });
        testResults.totalTests++;
        testResults.failedTests++;
    }

    try { await test7_AncientSteelForging(); } catch (e) {
        console.log('  ❌ 测试7执行失败:', e.message);
        console.log(e.stack);
        testResults.failures.push({ testName: '测试7执行', message: e.message });
        testResults.totalTests++;
        testResults.failedTests++;
    }

    try { await test8_DatabaseCarbonData(); } catch (e) {
        console.log('  ❌ 测试8执行失败:', e.message);
        testResults.failures.push({ testName: '测试8执行', message: e.message });
        testResults.totalTests++;
        testResults.failedTests++;
    }

    logSection('测试结果汇总');
    console.log(`  总测试数: ${testResults.totalTests}`);
    console.log(`  通过: ${testResults.passedTests} ✅`);
    console.log(`  失败: ${testResults.failedTests} ❌`);
    console.log(`  通过率: ${((testResults.passedTests / testResults.totalTests) * 100).toFixed(1)}%`);

    if (testResults.failures.length > 0) {
        console.log('\n  失败用例明细:');
        testResults.failures.forEach((f, i) => {
            console.log(`\n    ${i + 1}. ${f.testName}`);
            console.log(`       ${f.message}`);
        });
    }

    console.log('\n' + '='.repeat(60));

    return testResults;
}

runAllTests().catch(console.error);
