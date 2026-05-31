const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'forging.db');
const db = new sqlite3.Database(dbPath);

const SWORDS_SEED = [
    { name: '越王勾践剑', era: '春秋', region: '越国', folds: 20, temp: 1050, carbon: 0.7, desc: '千年不锈，花纹精美，被誉为天下第一剑', hardness: 58, toughness: 42, strength: 88 },
    { name: '干将', era: '春秋', region: '吴国', folds: 15, temp: 1000, carbon: 0.65, desc: '传说中的名剑，与莫邪成对', hardness: 55, toughness: 45, strength: 82 },
    { name: '莫邪', era: '春秋', region: '吴国', folds: 15, temp: 980, carbon: 0.6, desc: '干将之妻所铸，雌雄双剑', hardness: 53, toughness: 48, strength: 80 },
    { name: '龙渊', era: '战国', region: '楚国', folds: 18, temp: 1020, carbon: 0.68, desc: '即七星龙渊，诚信高洁之剑', hardness: 56, toughness: 44, strength: 85 },
    { name: '泰阿', era: '战国', region: '楚国', folds: 12, temp: 950, carbon: 0.55, desc: '威道之剑，楚王持之却敌', hardness: 50, toughness: 50, strength: 76 },
    { name: '鱼肠', era: '春秋', region: '吴国', folds: 25, temp: 1080, carbon: 0.75, desc: '短小锋利，专诸刺王僚所用', hardness: 62, toughness: 35, strength: 90 },
    { name: '纯钧', era: '春秋', region: '越国', folds: 22, temp: 1060, carbon: 0.72, desc: '尊贵无双之剑，薛烛赞叹', hardness: 60, toughness: 38, strength: 89 },
    { name: '湛卢', era: '春秋', region: '越国', folds: 16, temp: 990, carbon: 0.62, desc: '仁道之剑，不杀而屈人', hardness: 52, toughness: 52, strength: 78 },
    { name: '赤霄', era: '秦汉', region: '汉', folds: 10, temp: 920, carbon: 0.5, desc: '刘邦斩白蛇之剑，帝道之剑', hardness: 45, toughness: 55, strength: 70 },
    { name: '龙泉', era: '唐', region: '浙江', folds: 20, temp: 1040, carbon: 0.66, desc: '七大名剑之一，以产地命名', hardness: 57, toughness: 43, strength: 84 },
    { name: '倭刀', era: '宋', region: '日本', folds: 30, temp: 1100, carbon: 0.8, desc: '日本刀工艺源于唐刀，折叠锻打极精细', hardness: 64, toughness: 30, strength: 92 },
    { name: '大马士革刀', era: '古代', region: '中东', folds: 25, temp: 1070, carbon: 0.78, desc: '乌兹钢锻造，花纹如水波纹', hardness: 63, toughness: 32, strength: 91 }
];

function initDB() {
    return new Promise((resolve, reject) => {
        db.serialize(() => {
            db.run(`CREATE TABLE IF NOT EXISTS forging_params (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                fold_count INTEGER NOT NULL,
                forging_temp INTEGER NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`, (err) => { if (err) reject(err); });

            db.run(`CREATE TABLE IF NOT EXISTS steel_snapshots (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                param_id INTEGER,
                layer_count INTEGER NOT NULL,
                carbon_distribution TEXT NOT NULL,
                hardness REAL NOT NULL,
                toughness REAL NOT NULL,
                strength REAL NOT NULL,
                avg_carbon REAL NOT NULL,
                carbon_uniformity REAL,
                inclusion_concentration REAL,
                crack_damage REAL,
                purity REAL,
                forging_temp INTEGER,
                fold_count INTEGER,
                current_folds INTEGER,
                hammer_count INTEGER,
                carbon_stats TEXT,
                strength_history TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (param_id) REFERENCES forging_params(id)
            )`, (err) => { if (err) reject(err); });

            db.run(`CREATE TABLE IF NOT EXISTS ancient_swords (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                era TEXT NOT NULL,
                region TEXT NOT NULL,
                fold_count INTEGER NOT NULL,
                forging_temp INTEGER NOT NULL,
                carbon_content REAL NOT NULL,
                hardness INTEGER NOT NULL,
                toughness INTEGER NOT NULL,
                strength INTEGER NOT NULL,
                description TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`, (err) => { if (err) reject(err); });

            db.run(`CREATE TABLE IF NOT EXISTS forging_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                snapshot_id INTEGER,
                fold_index INTEGER NOT NULL,
                hammer_count INTEGER NOT NULL,
                layer_count INTEGER NOT NULL,
                strength REAL NOT NULL,
                hardness REAL NOT NULL,
                toughness REAL NOT NULL,
                purity REAL NOT NULL,
                crack_damage REAL NOT NULL,
                avg_carbon REAL NOT NULL,
                uniformity REAL NOT NULL,
                temperature REAL NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (snapshot_id) REFERENCES steel_snapshots(id)
            )`, (err) => { if (err) reject(err); });

            db.get("SELECT COUNT(*) as cnt FROM ancient_swords", [], (err, row) => {
                if (err) { reject(err); return; }
                if (row.cnt === 0) {
                    const stmt = db.prepare(
                        `INSERT INTO ancient_swords (name, era, region, fold_count, forging_temp, carbon_content, hardness, toughness, strength, description) 
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
                    );
                    SWORDS_SEED.forEach(s => {
                        stmt.run(s.name, s.era, s.region, s.folds, s.temp, s.carbon, s.hardness, s.toughness, s.strength, s.desc);
                    });
                    stmt.finalize();
                }
            });

            resolve();
        });
    });
}

function saveForgingParams(foldCount, forgingTemp) {
    return new Promise((resolve, reject) => {
        db.run(
            'INSERT INTO forging_params (fold_count, forging_temp) VALUES (?, ?)',
            [foldCount, forgingTemp],
            function(err) { if (err) reject(err); else resolve(this.lastID); }
        );
    });
}

function saveSteelSnapshot(paramId, snapshot) {
    return new Promise((resolve, reject) => {
        db.run(
            `INSERT INTO steel_snapshots 
             (param_id, layer_count, carbon_distribution, hardness, toughness, strength, avg_carbon,
              carbon_uniformity, inclusion_concentration, crack_damage, purity,
              forging_temp, fold_count, current_folds, hammer_count, carbon_stats, strength_history)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                paramId,
                snapshot.layerCount,
                JSON.stringify(snapshot.carbonDistribution),
                snapshot.hardness,
                snapshot.toughness,
                snapshot.strength,
                snapshot.avgCarbon,
                snapshot.carbonUniformity || null,
                snapshot.inclusionConcentration !== undefined ? snapshot.inclusionConcentration : null,
                snapshot.crackDamage !== undefined ? snapshot.crackDamage : null,
                snapshot.purity !== undefined ? snapshot.purity : null,
                snapshot.forgingTemp || null,
                snapshot.foldCount || null,
                snapshot.currentFolds !== undefined ? snapshot.currentFolds : null,
                snapshot.hammerCount !== undefined ? snapshot.hammerCount : null,
                snapshot.carbonStats ? JSON.stringify(snapshot.carbonStats) : null,
                snapshot.strengthHistory ? JSON.stringify(snapshot.strengthHistory) : null
            ],
            function(err) { if (err) reject(err); else resolve(this.lastID); }
        );
    });
}

function getForgingParams(limit = 20) {
    return new Promise((resolve, reject) => {
        db.all(
            'SELECT * FROM forging_params ORDER BY created_at DESC LIMIT ?',
            [limit],
            (err, rows) => { if (err) reject(err); else resolve(rows); }
        );
    });
}

function getSteelSnapshots(paramId) {
    return new Promise((resolve, reject) => {
        db.all(
            'SELECT * FROM steel_snapshots WHERE param_id = ? ORDER BY created_at DESC',
            [paramId],
            (err, rows) => {
                if (err) reject(err);
                else resolve(rows.map(parseSnapshotRow));
            }
        );
    });
}

function getAllSnapshots(limit = 50) {
    return new Promise((resolve, reject) => {
        db.all(
            `SELECT s.*, 
                    COALESCE(p.fold_count, s.fold_count) as fold_count, 
                    COALESCE(p.forging_temp, s.forging_temp) as forging_temp 
             FROM steel_snapshots s 
             LEFT JOIN forging_params p ON s.param_id = p.id 
             ORDER BY s.created_at DESC LIMIT ?`,
            [limit],
            (err, rows) => {
                if (err) reject(err);
                else resolve(rows.map(parseSnapshotRow));
            }
        );
    });
}

function getSnapshotById(id) {
    return new Promise((resolve, reject) => {
        db.get(
            'SELECT * FROM steel_snapshots WHERE id = ?',
            [id],
            (err, row) => {
                if (err) reject(err);
                else resolve(row ? parseSnapshotRow(row) : null);
            }
        );
    });
}

function deleteSnapshot(id) {
    return new Promise((resolve, reject) => {
        db.run('DELETE FROM steel_snapshots WHERE id = ?', [id], function(err) {
            if (err) reject(err);
            else resolve({ deleted: this.changes });
        });
    });
}

function parseSnapshotRow(row) {
    return {
        ...row,
        carbon_distribution: JSON.parse(row.carbon_distribution),
        carbon_stats: row.carbon_stats ? JSON.parse(row.carbon_stats) : null,
        strength_history: row.strength_history ? JSON.parse(row.strength_history) : null
    };
}

function getAllSwords() {
    return new Promise((resolve, reject) => {
        db.all('SELECT * FROM ancient_swords ORDER BY strength DESC', [], (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

function getSwordById(id) {
    return new Promise((resolve, reject) => {
        db.get('SELECT * FROM ancient_swords WHERE id = ?', [id], (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });
}

function saveForgingHistory(snapshotId, historyRecords) {
    return new Promise((resolve, reject) => {
        const stmt = db.prepare(
            `INSERT INTO forging_history (snapshot_id, fold_index, hammer_count, layer_count, strength, hardness, toughness, purity, crack_damage, avg_carbon, uniformity, temperature)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        historyRecords.forEach(r => {
            stmt.run(snapshotId, r.foldIndex, r.hammerCount, r.layerCount,
                     r.mechanicalProps.strength, r.mechanicalProps.hardness,
                     r.mechanicalProps.toughness, r.purity, r.crackDamage,
                     r.carbonStats.raw.avg, r.carbonStats.raw.uniformity, r.temperature);
        });
        stmt.finalize((err) => {
            if (err) reject(err);
            else resolve({ count: historyRecords.length });
        });
    });
}

function getForgingHistory(snapshotId) {
    return new Promise((resolve, reject) => {
        db.all(
            'SELECT * FROM forging_history WHERE snapshot_id = ? ORDER BY fold_index ASC',
            [snapshotId],
            (err, rows) => { if (err) reject(err); else resolve(rows); }
        );
    });
}

function getPerformanceSummary() {
    return new Promise((resolve, reject) => {
        db.all(
            `SELECT 
                COUNT(*) as total_snapshots,
                AVG(strength) as avg_strength,
                MAX(strength) as max_strength,
                MIN(strength) as min_strength,
                AVG(hardness) as avg_hardness,
                AVG(toughness) as avg_toughness,
                AVG(purity) as avg_purity,
                AVG(crack_damage) as avg_crack_damage,
                AVG(carbon_uniformity) as avg_uniformity
             FROM steel_snapshots`,
            [],
            (err, rows) => { if (err) reject(err); else resolve(rows[0]); }
        );
    });
}

function getStrengthCurveData(limit = 10) {
    return new Promise((resolve, reject) => {
        db.all(
            `SELECT id, strength, hardness, toughness, purity, current_folds, hammer_count, crack_damage, avg_carbon, carbon_uniformity, created_at
             FROM steel_snapshots 
             ORDER BY created_at DESC LIMIT ?`,
            [limit],
            (err, rows) => { if (err) reject(err); else resolve(rows); }
        );
    });
}

function compareWithSword(snapshotStrength, snapshotHardness, snapshotToughness) {
    return new Promise((resolve, reject) => {
        db.all(
            `SELECT *, 
                    ABS(strength - ?) + ABS(hardness - ?) + ABS(toughness - ?) as distance
             FROM ancient_swords 
             ORDER BY distance ASC LIMIT 3`,
            [snapshotStrength, snapshotHardness, snapshotToughness],
            (err, rows) => { if (err) reject(err); else resolve(rows); }
        );
    });
}

module.exports = {
    initDB,
    saveForgingParams,
    saveSteelSnapshot,
    getForgingParams,
    getSteelSnapshots,
    getAllSnapshots,
    getSnapshotById,
    deleteSnapshot,
    getAllSwords,
    getSwordById,
    saveForgingHistory,
    getForgingHistory,
    getPerformanceSummary,
    getStrengthCurveData,
    compareWithSword
};
