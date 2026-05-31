const AncientMetallurgy = (function() {
    'use strict';

    const CONFIG = {
        BRITTLE_TEMP_THRESHOLD: 700,
        MIN_INCLUSION: 0.02,
        MAX_CRACK_DAMAGE: 100,
        DIFFUSION_BASE: 1e-8,
        DIFFUSION_ACTIVATION: 140000,
        GAS_CONSTANT: 8.314
    };

    class CarbonDiffusionModel {
        constructor() {
            this.D0 = CONFIG.DIFFUSION_BASE;
            this.Q = CONFIG.DIFFUSION_ACTIVATION;
            this.R = CONFIG.GAS_CONSTANT;
        }

        calculateDiffusionCoefficient(temperature) {
            const tempKelvin = temperature + 273.15;
            return this.D0 * Math.exp(-this.Q / (this.R * tempKelvin));
        }

        diffuse(layers, temperature, timeFactor = 0.1) {
            if (layers.length <= 1) return [...layers];
            
            const D = this.calculateDiffusionCoefficient(temperature);
            const effectiveD = D * 1e12 * timeFactor;
            
            const newLayers = [...layers];
            
            for (let iteration = 0; iteration < 5; iteration++) {
                const temp = [...newLayers];
                for (let i = 1; i < temp.length - 1; i++) {
                    const laplacian = temp[i + 1] - 2 * temp[i] + temp[i - 1];
                    newLayers[i] = temp[i] + effectiveD * laplacian;
                }
            }
            
            return newLayers.map(c => Math.max(0, Math.min(2, c)));
        }

        foldAndDiffuse(layers, temperature) {
            const halfLen = Math.floor(layers.length / 2);
            const firstHalf = layers.slice(0, halfLen);
            const secondHalf = layers.slice(halfLen).reverse();
            
            const folded = [];
            for (let i = 0; i < Math.max(firstHalf.length, secondHalf.length); i++) {
                if (i < secondHalf.length) folded.push(secondHalf[i]);
                if (i < firstHalf.length) folded.push(firstHalf[i]);
            }
            
            const newLayers = [];
            folded.forEach(c => {
                newLayers.push(c);
                newLayers.push(c);
            });
            
            return this.diffuse(newLayers, temperature, 0.2);
        }

        calculateStats(layers) {
            const sorted = [...layers].sort((a, b) => a - b);
            const min = sorted[0];
            const max = sorted[sorted.length - 1];
            const median = sorted.length % 2 === 0 
                ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2 
                : sorted[Math.floor(sorted.length / 2)];
            const avg = layers.reduce((a, b) => a + b, 0) / layers.length;
            const variance = layers.reduce((a, b) => a + Math.pow(b - avg, 2), 0) / layers.length;
            const stdDev = Math.sqrt(variance);
            const range = max - min;

            const q1 = sorted[Math.floor(sorted.length * 0.25)];
            const q3 = sorted[Math.floor(sorted.length * 0.75)];
            const iqr = q3 - q1;

            let lowCarbonCount = 0;
            let highCarbonCount = 0;
            layers.forEach(c => {
                if (c < avg - stdDev) lowCarbonCount++;
                if (c > avg + stdDev) highCarbonCount++;
            });

            const uniformity = Math.max(0, 100 - stdDev * 100);

            return {
                min: min.toFixed(4),
                max: max.toFixed(4),
                median: median.toFixed(4),
                avg: avg.toFixed(4),
                stdDev: stdDev.toFixed(4),
                range: range.toFixed(4),
                q1: q1.toFixed(4),
                q3: q3.toFixed(4),
                iqr: iqr.toFixed(4),
                lowCarbonCount,
                highCarbonCount,
                totalLayers: layers.length,
                uniformity: uniformity.toFixed(2),
                raw: { min, max, median, avg, stdDev, uniformity }
            };
        }
    }

    class InclusionRefinementModel {
        constructor() {
            this.hammerBreakRateBase = 0.03;
            this.hammerBreakRateTempFactor = 0.05;
            this.foldBreakRateBase = 0.08;
            this.foldBreakRateTempFactor = 0.1;
            this.minInclusion = CONFIG.MIN_INCLUSION;
        }

        refineOnHammer(inclusionConcentration, temperature) {
            const breakRate = this.hammerBreakRateBase + 
                             (temperature / 1500) * this.hammerBreakRateTempFactor;
            return Math.max(this.minInclusion, inclusionConcentration * (1 - breakRate));
        }

        refineOnFold(inclusionConcentration, temperature) {
            const breakRate = this.foldBreakRateBase + 
                             (temperature / 1500) * this.foldBreakRateTempFactor;
            return Math.max(this.minInclusion, inclusionConcentration * (1 - breakRate));
        }

        calculatePurity(inclusionConcentration) {
            return (1 - inclusionConcentration) * 100;
        }

        getPurityLevel(purity) {
            if (purity >= 95) return 'ultra-pure';
            if (purity >= 85) return 'high-purity';
            if (purity >= 70) return 'medium-purity';
            if (purity >= 50) return 'low-purity';
            return 'crude';
        }
    }

    class CrackPropagationModel {
        constructor() {
            this.threshold = CONFIG.BRITTLE_TEMP_THRESHOLD;
            this.maxDamage = CONFIG.MAX_CRACK_DAMAGE;
            this.crackGrowthBase = 8;
            this.crackGrowthRange = 7;
        }

        isBrittle(temperature) {
            return temperature < this.threshold;
        }

        propagateCracks(crackDamage, temperature, randomSeed = Math.random()) {
            if (!this.isBrittle(temperature)) {
                return { damage: crackDamage, newCracks: 0 };
            }

            const tempFactor = (this.threshold - temperature) / this.threshold;
            const crackIncrease = tempFactor * (this.crackGrowthBase + randomSeed * this.crackGrowthRange);
            const newDamage = Math.min(this.maxDamage, crackDamage + crackIncrease);
            
            const crackCount = Math.floor(tempFactor * 3) + 1;

            return {
                damage: newDamage,
                newCracks: crackCount,
                tempFactor,
                generateCrack: (bounds = { x: [250, 550], y: [330, 380] }) => {
                    return {
                        x: bounds.x[0] + Math.random() * (bounds.x[1] - bounds.x[0]),
                        y: bounds.y[0] + Math.random() * (bounds.y[1] - bounds.y[0]),
                        length: 15 + Math.random() * 35,
                        angle: -Math.PI / 4 + Math.random() * Math.PI / 2,
                        age: 0
                    };
                }
            };
        }

        getDamageLevel(damage) {
            if (damage <= 5) return 'none';
            if (damage <= 20) return 'minor';
            if (damage <= 40) return 'moderate';
            if (damage <= 60) return 'severe';
            return 'critical';
        }

        getWarningMessage(damage) {
            const level = this.getDamageLevel(damage);
            switch (level) {
                case 'minor': return '轻微裂纹，建议提高温度';
                case 'moderate': return '中度裂纹，需立即升温';
                case 'severe': return '严重裂纹，停止锻打';
                case 'critical': return '危险！钢材即将断裂';
                default: return null;
            }
        }
    }

    class MechanicalProperties {
        constructor() {
            this.hardnessBase = 15;
            this.hardnessCarbonFactor = 25;
            this.toughnessBase = 60;
            this.toughnessCarbonPenalty = 30;
            this.strengthBase = 30;
            this.strengthCarbonFactor = 20;
            this.strengthUniformityFactor = 0.3;
            this.strengthLayerFactor = 0.4;
            this.strengthPurityFactor = 0.5;
            this.strengthCrackPenalty = 1.5;
        }

        calculate(layers, carbonStats, purity, crackDamage) {
            const avgCarbon = carbonStats.raw.avg;
            const uniformity = carbonStats.raw.uniformity;
            const layerCount = layers.length;

            const hardnessBase = this.hardnessBase + avgCarbon * this.hardnessCarbonFactor;
            const purityHardnessBonus = purity * 0.15;
            const crackHardnessPenalty = crackDamage * 0.3;
            let hardness = Math.min(65, hardnessBase * (0.8 + uniformity / 500) + purityHardnessBonus - crackHardnessPenalty);
            hardness = Math.max(10, hardness);

            const toughnessBase = this.toughnessBase - avgCarbon * this.toughnessCarbonPenalty;
            const layerToughnessBonus = layerCount * 0.15;
            const purityToughnessBonus = purity * 0.2;
            const crackToughnessPenalty = crackDamage * 1.2;
            let toughness = toughnessBase * (0.7 + uniformity / 300) + layerToughnessBonus + purityToughnessBonus - crackToughnessPenalty;
            toughness = Math.max(5, toughness);

            const carbonStrengthBonus = avgCarbon * this.strengthCarbonFactor;
            const uniformityStrengthBonus = uniformity * this.strengthUniformityFactor;
            const layerStrengthBonus = Math.min(layerCount, 100) * this.strengthLayerFactor;
            const purityStrengthBonus = purity * this.strengthPurityFactor;
            const crackStrengthPenalty = crackDamage * this.strengthCrackPenalty;
            let strength = this.strengthBase + carbonStrengthBonus + uniformityStrengthBonus + layerStrengthBonus + purityStrengthBonus - crackStrengthPenalty;
            strength = Math.max(15, strength);

            const quality = (hardness * 0.3 + toughness * 0.3 + strength * 0.4) * (uniformity / 100) * (1 - crackDamage / 200);

            return {
                avgCarbon,
                uniformity,
                hardness: Math.round(hardness),
                toughness: Math.round(toughness),
                strength: Math.round(strength),
                quality: Math.round(quality),
                purity: Math.round(purity)
            };
        }

        getGrade(quality) {
            if (quality >= 90) return 'S';
            if (quality >= 80) return 'A';
            if (quality >= 70) return 'B';
            if (quality >= 60) return 'C';
            if (quality >= 50) return 'D';
            return 'E';
        }
    }

    class ForgingHistory {
        constructor() {
            this.records = [];
            this.maxRecords = 100;
        }

        record(foldIndex, hammerCount, layers, carbonStats, inclusionConcentration, crackDamage, mechanicalProps, temperature) {
            const record = {
                timestamp: Date.now(),
                foldIndex,
                hammerCount,
                layerCount: layers.length,
                carbonDistribution: [...layers],
                carbonStats: { ...carbonStats },
                inclusionConcentration,
                crackDamage,
                mechanicalProps: { ...mechanicalProps },
                temperature,
                purity: mechanicalProps.purity
            };

            this.records.push(record);
            
            if (this.records.length > this.maxRecords) {
                this.records.shift();
            }

            return record;
        }

        getByFold(foldIndex) {
            return this.records.filter(r => r.foldIndex === foldIndex);
        }

        getLast() {
            return this.records[this.records.length - 1];
        }

        getStrengthHistory() {
            return this.records.map(r => ({
                fold: r.foldIndex,
                hammer: r.hammerCount,
                strength: r.mechanicalProps.strength,
                timestamp: r.timestamp
            }));
        }

        getCarbonHistory() {
            return this.records.map(r => ({
                fold: r.foldIndex,
                avgCarbon: r.carbonStats.raw.avg,
                uniformity: r.carbonStats.raw.uniformity,
                distribution: r.carbonDistribution
            }));
        }

        getPurityHistory() {
            return this.records.map(r => ({
                fold: r.foldIndex,
                purity: r.purity,
                inclusion: r.inclusionConcentration
            }));
        }

        exportJSON() {
            return {
                exportTime: new Date().toISOString(),
                recordCount: this.records.length,
                records: this.records
            };
        }

        clear() {
            this.records = [];
        }
    }

    class AncientSteelForging {
        constructor(options = {}) {
            this.initialCarbon = options.initialCarbon || 0.6;
            this.forgingTemp = options.forgingTemp || 900;
            
            this.carbonModel = new CarbonDiffusionModel();
            this.inclusionModel = new InclusionRefinementModel();
            this.crackModel = new CrackPropagationModel();
            this.mechProps = new MechanicalProperties();
            this.history = new ForgingHistory();

            this.reset();
        }

        reset() {
            this.layers = Array.isArray(this.initialCarbon) 
                ? [...this.initialCarbon] 
                : [this.initialCarbon];
            this.inclusionConcentration = 1.0;
            this.crackDamage = 0;
            this.cracks = [];
            this.currentFolds = 0;
            this.hammerCount = 0;
            this.steelTemperature = this.forgingTemp;
            this.history.clear();
            return this;
        }

        hammer() {
            this.hammerCount++;

            this.inclusionConcentration = this.inclusionModel.refineOnHammer(
                this.inclusionConcentration, 
                this.steelTemperature
            );

            const crackResult = this.crackModel.propagateCracks(
                this.crackDamage, 
                this.steelTemperature
            );
            this.crackDamage = crackResult.damage;

            if (crackResult.newCracks > 0) {
                for (let i = 0; i < crackResult.newCracks; i++) {
                    this.cracks.push(crackResult.generateCrack());
                }
            }

            this.layers = this.carbonModel.diffuse(
                this.layers, 
                this.steelTemperature, 
                0.1
            );

            return this.getState();
        }

        fold() {
            this.currentFolds++;

            this.layers = this.carbonModel.foldAndDiffuse(
                this.layers, 
                this.steelTemperature
            );

            this.inclusionConcentration = this.inclusionModel.refineOnFold(
                this.inclusionConcentration, 
                this.steelTemperature
            );

            return this.getState();
        }

        heatTo(temperature) {
            this.steelTemperature = Math.min(temperature, 1300);
            return this;
        }

        cool(amount = 5) {
            this.steelTemperature = Math.max(20, this.steelTemperature - amount);
            return this;
        }

        getCarbonStats() {
            return this.carbonModel.calculateStats(this.layers);
        }

        getPurity() {
            return this.inclusionModel.calculatePurity(this.inclusionConcentration);
        }

        getMechanicalProperties() {
            const carbonStats = this.getCarbonStats();
            const purity = this.getPurity();
            return this.mechProps.calculate(this.layers, carbonStats, purity, this.crackDamage);
        }

        recordHistory() {
            const carbonStats = this.getCarbonStats();
            const mechProps = this.getMechanicalProperties();
            
            return this.history.record(
                this.currentFolds,
                this.hammerCount,
                this.layers,
                carbonStats,
                this.inclusionConcentration,
                this.crackDamage,
                mechProps,
                this.steelTemperature
            );
        }

        getHistory() {
            return this.history;
        }

        getState() {
            const carbonStats = this.getCarbonStats();
            const purity = this.getPurity();
            const mechProps = this.mechProps.calculate(this.layers, carbonStats, purity, this.crackDamage);

            return {
                layers: [...this.layers],
                layerCount: this.layers.length,
                carbonStats,
                inclusionConcentration: this.inclusionConcentration,
                purity,
                crackDamage: this.crackDamage,
                cracks: [...this.cracks],
                mechanicalProps: mechProps,
                currentFolds: this.currentFolds,
                hammerCount: this.hammerCount,
                steelTemperature: this.steelTemperature,
                isBrittle: this.crackModel.isBrittle(this.steelTemperature),
                purityLevel: this.inclusionModel.getPurityLevel(purity),
                crackLevel: this.crackModel.getDamageLevel(this.crackDamage)
            };
        }

        generateQualityComment() {
            const state = this.getState();
            const comments = [];
            
            if (state.purity >= 90) {
                comments.push('✅ 纯净度优秀，夹杂已充分破碎');
            } else if (state.purity >= 70) {
                comments.push('⚠️ 纯净度良好，建议继续锻打');
            } else {
                comments.push('❌ 纯净度不足，需增加折叠锻打次数');
            }

            const uniformity = state.carbonStats.raw.uniformity;
            if (uniformity >= 95) {
                comments.push('✅ 碳分布极均匀');
            } else if (uniformity >= 85) {
                comments.push('⚠️ 碳分布均匀度良好');
            } else {
                comments.push('❌ 碳分布偏析严重，需继续扩散');
            }

            if (state.crackDamage <= 10) {
                comments.push('✅ 无明显裂纹');
            } else if (state.crackDamage <= 30) {
                comments.push('⚠️ 存在轻微裂纹');
            } else {
                comments.push('❌ 裂纹严重，钢材质量下降');
            }

            const grade = this.mechProps.getGrade(state.mechanicalProps.quality);
            comments.push(`\n🏆 综合品质等级: ${grade}`);

            return comments;
        }
    }

    return {
        CONFIG,
        CarbonDiffusionModel,
        InclusionRefinementModel,
        CrackPropagationModel,
        MechanicalProperties,
        ForgingHistory,
        AncientSteelForging,

        createForging: (options) => new AncientSteelForging(options)
    };
})();

if (typeof module !== 'undefined' && module.exports) {
    module.exports = AncientMetallurgy;
}
