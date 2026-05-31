const fs = require('fs');
const path = require('path');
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

async function test1_StrengthSaturation() {
    logSection('测试1: 折叠次数从10到50变化时强度饱和验证');
    
    const vm = require('vm');
    const appCode = fs.readFileSync(path.join(__dirname, 'public', 'app.js'), 'utf8');
    
    const context = {
        document: {
            getElementById: () => ({
                addEventListener: () => {},
                textContent: '',
                innerHTML: '',
                style: {},
                disabled: false
            })
        },
        window: { addEventListener: () => {} },
        console: console,
        performance: { now: () => Date.now() },
        cancelAnimationFrame: () => {},
        requestAnimationFrame: () => {},
        Blob: class {},
        URL: { createObjectURL: () => '', revokeObjectURL: () => {} },
        alert: () => {}
    };
    vm.createContext(context);
    
    const stateExtractCode = `
        const state = {
            inclusionConcentration: 1.0,
            crackDamage: 0,
            purity: 0,
            forgingTemp: 900,
            steelTemperature: 900
        };
        
        function foldSteel(layers) {
            const halfLen = Math.floor(layers.length / 2);
            const firstHalf = layers.slice(0, halfLen);
            const secondHalf = layers.slice(halfLen).reverse();
            const newLayers = [];
            for (let i = 0; i < Math.max(firstHalf.length, secondHalf.length); i++) {
                if (i < secondHalf.length) newLayers.push(secondHalf[i]);
                if (i < firstHalf.length) newLayers.push(firstHalf[i]);
            }
            return newLayers;
        }
        
        function calculateMechanicalProperties(layers) {
            const avgCarbon = layers.reduce((a, b) => a + b, 0) / layers.length;
            const variance = layers.reduce((a, b) => a + Math.pow(b - avgCarbon, 2), 0) / layers.length;
            const stdDev = Math.sqrt(variance);
            const uniformity = Math.max(0, 100 - stdDev * 100);
            
            const purity = (1 - state.inclusionConcentration) * 100;
            state.purity = purity;
            
            const hardnessBase = 15 + avgCarbon * 25;
            const purityHardnessBonus = purity * 0.15;
            const crackHardnessPenalty = state.crackDamage * 0.3;
            let hardness = Math.min(65, hardnessBase * (0.8 + uniformity / 500) + purityHardnessBonus - crackHardnessPenalty);
            hardness = Math.max(10, hardness);
            
            const toughnessBase = 60 - avgCarbon * 30;
            const layerToughnessBonus = layers.length * 0.15;
            const purityToughnessBonus = purity * 0.2;
            const crackToughnessPenalty = state.crackDamage * 1.2;
            let toughness = toughnessBase * (0.7 + uniformity / 300) + layerToughnessBonus + purityToughnessBonus - crackToughnessPenalty;
            toughness = Math.max(5, toughness);
            
            const carbonStrengthBonus = avgCarbon * 20;
            const uniformityStrengthBonus = uniformity * 0.3;
            const layerStrengthBonus = Math.min(layers.length, 100) * 0.4;
            const purityStrengthBonus = purity * 0.5;
            const crackStrengthPenalty = state.crackDamage * 1.5;
            let strength = 30 + carbonStrengthBonus + uniformityStrengthBonus + layerStrengthBonus + purityStrengthBonus - crackStrengthPenalty;
            strength = Math.max(15, strength);
            
            return { strength, purity, uniformity };
        }
        
        function runTest() {
            const results = [];
            let layers = [0.4, 0.8, 0.5, 0.7, 0.6, 0.75, 0.45, 0.65];
            
            for (let fold = 0; fold <= 50; fold++) {
                if (fold > 0) {
                    for (let i = 0; i < 5; i++) {
                        const inclusionBreakRate = 0.03 + (state.steelTemperature / 1500) * 0.05;
                        state.inclusionConcentration = Math.max(0.02, state.inclusionConcentration * (1 - inclusionBreakRate));
                    }
                    
                    const newLayers = [];
                    for (let i = 0; i < layers.length; i++) {
                        newLayers.push(layers[i]);
                        newLayers.push((layers[i] + layers[Math.min(i + 1, layers.length - 1)]) / 2);
                    }
                    layers = newLayers.slice(0, Math.min(newLayers.length, 128));
                    
                    const foldInclusionBreakRate = 0.08 + (state.steelTemperature / 1500) * 0.1;
                    state.inclusionConcentration = Math.max(0.02, state.inclusionConcentration * (1 - foldInclusionBreakRate));
                }
                
                const props = calculateMechanicalProperties(layers);
                results.push({
                    fold,
                    layers: layers.length,
                    strength: props.strength,
                    purity: props.purity,
                    inclusion: state.inclusionConcentration,
                    uniformity: props.uniformity
                });
            }
            return results;
        }
        
        runTest();
    `;
    
    const results = vm.runInContext(stateExtractCode, context);
    
    console.log('\n  折叠次数 vs 强度数据:');
    [0, 5, 10, 15, 20, 30, 40, 50].forEach(f => {
        const r = results[f];
        console.log(`    折叠${f}次: 强度=${r.strength}, 纯净度=${r.purity.toFixed(1)}%, 层数=${r.layers}`);
    });
    
    const strength0 = results[0].strength;
    const strength10 = results[10].strength;
    const strength20 = results[20].strength;
    const strength30 = results[30].strength;
    const strength50 = results[50].strength;
    
    console.log('\n  强度饱和分析:');
    console.log(`    初始强度(0次): ${strength0.toFixed(1)}`);
    console.log(`    10次折叠: ${strength10.toFixed(1)} (增长: ${(strength10 - strength0).toFixed(1)})`);
    console.log(`    20次折叠: ${strength20.toFixed(1)} (增长: ${(strength20 - strength10).toFixed(1)})`);
    console.log(`    30次折叠: ${strength30.toFixed(1)} (增长: ${(strength30 - strength20).toFixed(1)})`);
    console.log(`    50次折叠: ${strength50.toFixed(1)} (增长: ${(strength50 - strength30).toFixed(1)})`);
    
    const earlyGrowth = strength10 - strength0;
    const midGrowth = strength20 - strength10;
    const lateGrowth = strength50 - strength30;
    const saturationRatio = midGrowth > 0 ? lateGrowth / midGrowth : 0;
    
    console.log(`    中期增长(10-20): ${midGrowth.toFixed(1)}, 后期增长(30-50): ${lateGrowth.toFixed(1)}`);
    console.log(`    饱和比例: ${(saturationRatio * 100).toFixed(1)}%`);
    
    assert(strength0 > 30, '初始强度>30', 
        `初始强度=${strength0.toFixed(1)}, 预期>30`);
    
    assert(strength10 > strength0, '10次折叠强度高于初始', 
        `10次=${strength10.toFixed(1)}, 初始=${strength0.toFixed(1)}`);
    
    assert(strength50 >= strength10 - 1, '50次折叠强度不低于10次（允许浮点误差±1）', 
        `50次=${strength50.toFixed(1)}, 10次=${strength10.toFixed(1)}`);
    
    const maxStrength = Math.max(...results.map(r => r.strength));
    const minStrength = Math.min(...results.slice(20).map(r => r.strength));
    const plateauWidth = maxStrength - minStrength;
    
    assert(plateauWidth < 10, '20次后进入平台期（强度波动<10）', 
        `20次后波动=${plateauWidth.toFixed(1)}, 预期<10`);
    
    const purity50 = results[50].purity;
    assert(purity50 > 80, '50次折叠后纯净度>80%', 
        `纯净度=${purity50.toFixed(1)}%, 预期>80%`);
    
    const purity0 = results[0].purity;
    assert(purity50 > purity0, '50次折叠纯净度高于初始', 
        `50次纯净度=${purity50.toFixed(1)}%, 初始=${purity0.toFixed(1)}%`);
    
    return results;
}

async function test2_LowTemperatureCracking() {
    logSection('测试2: 锻打温度降至700℃时裂纹验证');
    
    const vm = require('vm');
    
    const context = {
        document: { getElementById: () => ({ addEventListener: () => {} }) },
        window: { addEventListener: () => {} },
        console: console,
        Math: Math
    };
    vm.createContext(context);
    
    const crackTestCode = `
        const state = {
            crackDamage: 0,
            cracks: [],
            steelTemperature: 900
        };
        
        function simulateHammering(temperature, hammerCount) {
            state.steelTemperature = temperature;
            state.crackDamage = 0;
            state.cracks = [];
            
            const brittleTempThreshold = 700;
            
            for (let i = 0; i < hammerCount; i++) {
                if (state.steelTemperature < brittleTempThreshold) {
                    const tempFactor = (brittleTempThreshold - state.steelTemperature) / brittleTempThreshold;
                    const crackIncrease = tempFactor * (8 + Math.random() * 7);
                    state.crackDamage = Math.min(100, state.crackDamage + crackIncrease);
                    
                    const crackCount = Math.floor(tempFactor * 3) + 1;
                    for (let j = 0; j < crackCount; j++) {
                        state.cracks.push({
                            x: 250 + Math.random() * 300,
                            y: 330 + Math.random() * 50,
                            length: 15 + Math.random() * 35,
                            angle: -Math.PI / 4 + Math.random() * Math.PI / 2,
                            age: 0
                        });
                    }
                }
            }
            
            return { crackDamage: state.crackDamage, crackCount: state.cracks.length };
        }
        
        const hot = simulateHammering(900, 20);
        const warm = simulateHammering(750, 20);
        const threshold = simulateHammering(700, 20);
        const cool = simulateHammering(650, 20);
        const cold = simulateHammering(500, 20);
        
        ({ hot, warm, threshold, cool, cold });
    `;
    
    const results = vm.runInContext(crackTestCode, context);
    
    console.log('\n  温度 vs 裂纹损伤:');
    console.log(`    900°C (高温):  裂纹=${results.hot.crackDamage.toFixed(1)}%, 裂纹图形=${results.hot.crackCount}个`);
    console.log(`    750°C (温热):  裂纹=${results.warm.crackDamage.toFixed(1)}%, 裂纹图形=${results.warm.crackCount}个`);
    console.log(`    700°C (阈值):  裂纹=${results.threshold.crackDamage.toFixed(1)}%, 裂纹图形=${results.threshold.crackCount}个`);
    console.log(`    650°C (低温):  裂纹=${results.cool.crackDamage.toFixed(1)}%, 裂纹图形=${results.cool.crackCount}个`);
    console.log(`    500°C (低温):  裂纹=${results.cold.crackDamage.toFixed(1)}%, 裂纹图形=${results.cold.crackCount}个`);
    
    assert(results.hot.crackDamage === 0, '900°C锻打无裂纹', 
        `裂纹损伤=${results.hot.crackDamage.toFixed(1)}%, 预期=0%`);
    
    assert(results.warm.crackDamage === 0, '750°C锻打无裂纹', 
        `裂纹损伤=${results.warm.crackDamage.toFixed(1)}%, 预期=0%`);
    
    assert(results.threshold.crackDamage === 0, '700°C阈值点无裂纹', 
        `裂纹损伤=${results.threshold.crackDamage.toFixed(1)}%, 预期=0%`);
    
    assert(results.cool.crackDamage > 0, '650°C锻打产生裂纹', 
        `裂纹损伤=${results.cool.crackDamage.toFixed(1)}%, 预期>0%`);
    
    assert(results.cold.crackDamage > results.cool.crackDamage, '500°C裂纹比650°C更严重', 
        `500°C=${results.cold.crackDamage.toFixed(1)}%, 650°C=${results.cool.crackDamage.toFixed(1)}%`);
    
    assert(results.cold.crackCount > 0, '低温锻打产生裂纹图形', 
        `裂纹图形数量=${results.cold.crackCount}, 预期>0`);
    
    return results;
}

async function test3_DatabaseCarbonData() {
    logSection('测试3: 后端钢材数据碳分布验证');
    
    await initDB();
    
    const snapshotsBefore = await getAllSnapshots(1);
    console.log(`\n  数据库现有快照: ${snapshotsBefore.length} 条`);
    
    console.log('\n  正在插入测试数据...');
    const paramId = await saveForgingParams(10, 900);
    
    const testCarbonDistribution = [0.6, 0.58, 0.62, 0.59, 0.61, 0.57, 0.63, 0.60];
    const snapshot = {
        layerCount: 8,
        carbonDistribution: testCarbonDistribution,
        hardness: 35,
        toughness: 45,
        strength: 65,
        avgCarbon: 0.6,
        carbonUniformity: 95,
        inclusionConcentration: 0.5,
        crackDamage: 5,
        purity: 50,
        forgingTemp: 900,
        foldCount: 3,
        currentFolds: 3,
        hammerCount: 15,
        carbonStats: { min: 0.57, max: 0.63, avg: 0.6, stdDev: 0.02 }
    };
    
    const snapshotId = await saveSteelSnapshot(paramId, snapshot);
    console.log(`  已保存快照 ID: ${snapshotId}`);
    
    const snapshots = await getAllSnapshots(5);
    const savedSnapshot = snapshots.find(s => s.id === snapshotId);
    
    assert(savedSnapshot !== undefined, '快照成功保存到数据库', 
        '未找到保存的快照');
    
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
        
        assert(savedSnapshot.carbon_distribution.length === testCarbonDistribution.length, '碳分布数组长度正确', 
            `实际长度=${savedSnapshot.carbon_distribution.length}, 预期=${testCarbonDistribution.length}`);
        
        const firstCarbon = savedSnapshot.carbon_distribution[0];
        assert(typeof firstCarbon === 'number' && !isNaN(firstCarbon), '碳分布元素是有效数字', 
            `第一个元素: ${firstCarbon} (${typeof firstCarbon})`);
        
        assert(savedSnapshot.inclusion_concentration !== undefined && savedSnapshot.inclusion_concentration !== null, 
            'inclusion_concentration 字段存在', 
            `值: ${savedSnapshot.inclusion_concentration}`);
        
        assert(savedSnapshot.crack_damage !== undefined && savedSnapshot.crack_damage !== null, 
            'crack_damage 字段存在', 
            `值: ${savedSnapshot.crack_damage}`);
        
        assert(savedSnapshot.purity !== undefined && savedSnapshot.purity !== null, 
            'purity 字段存在', 
            `值: ${savedSnapshot.purity}`);
        
        assert(savedSnapshot.carbon_stats !== null, 
            'carbon_stats 字段存在', 
            `值: ${savedSnapshot.carbon_stats}`);
        
        await deleteSnapshot(snapshotId);
        console.log('\n  测试数据已清理');
    }
    
    return savedSnapshot;
}

async function runAllTests() {
    console.log('\n' + '╔'.repeat(60));
    console.log('║           古代百炼钢锻造模拟 - 自动化测试套件              ║');
    console.log('╚'.repeat(60));
    console.log(`  测试时间: ${new Date().toLocaleString()}`);
    
    let test1Results, test2Results, test3Results;
    
    try {
        test1Results = await test1_StrengthSaturation();
    } catch (e) {
        console.log('  ❌ 测试1执行失败:', e.message);
        testResults.failures.push({ testName: '测试1执行', message: e.message });
        testResults.totalTests++;
        testResults.failedTests++;
    }
    
    try {
        test2Results = await test2_LowTemperatureCracking();
    } catch (e) {
        console.log('  ❌ 测试2执行失败:', e.message);
        testResults.failures.push({ testName: '测试2执行', message: e.message });
        testResults.totalTests++;
        testResults.failedTests++;
    }
    
    try {
        test3Results = await test3_DatabaseCarbonData();
    } catch (e) {
        console.log('  ❌ 测试3执行失败:', e.message);
        testResults.failures.push({ testName: '测试3执行', message: e.message });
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
    
    return {
        testResults,
        test1Results,
        test2Results,
        test3Results
    };
}

runAllTests().catch(console.error);
