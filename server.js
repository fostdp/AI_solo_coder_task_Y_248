const express = require('express');
const cors = require('cors');
const path = require('path');
const {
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
} = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

initDB()
  .then(() => console.log('数据库初始化成功'))
  .catch(err => console.error('数据库初始化失败:', err));

app.post('/api/forging-params', async (req, res) => {
  try {
    const { fold_count, forging_temp } = req.body;
    if (fold_count === undefined || forging_temp === undefined) {
      return res.status(400).json({ error: '缺少必要参数' });
    }
    const id = await saveForgingParams(fold_count, forging_temp);
    res.json({ id, fold_count, forging_temp });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/steel-snapshots', async (req, res) => {
  try {
    const { param_id, snapshot, history } = req.body;
    if (!snapshot) {
      return res.status(400).json({ error: '缺少快照数据' });
    }
    const id = await saveSteelSnapshot(param_id || null, snapshot);

    if (history && history.length > 0) {
      await saveForgingHistory(id, history);
    }

    res.json({ id, ...snapshot });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/forging-params', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 20;
    const params = await getForgingParams(limit);
    res.json(params);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/steel-snapshots', async (req, res) => {
  try {
    const { param_id, limit } = req.query;
    if (param_id) {
      const snapshots = await getSteelSnapshots(parseInt(param_id));
      res.json(snapshots);
    } else {
      const snapshots = await getAllSnapshots(parseInt(limit) || 50);
      res.json(snapshots);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/steel-snapshots/:id', async (req, res) => {
  try {
    const snapshot = await getSnapshotById(parseInt(req.params.id));
    if (!snapshot) {
      return res.status(404).json({ error: '快照不存在' });
    }
    res.json(snapshot);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/steel-snapshots/:id', async (req, res) => {
  try {
    const result = await deleteSnapshot(parseInt(req.params.id));
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/ancient-swords', async (req, res) => {
  try {
    const swords = await getAllSwords();
    res.json(swords);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/ancient-swords/:id', async (req, res) => {
  try {
    const sword = await getSwordById(parseInt(req.params.id));
    if (!sword) {
      return res.status(404).json({ error: '刀剑不存在' });
    }
    res.json(sword);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/forging-history/:snapshotId', async (req, res) => {
  try {
    const history = await getForgingHistory(parseInt(req.params.snapshotId));
    res.json(history);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/analysis/performance-summary', async (req, res) => {
  try {
    const summary = await getPerformanceSummary();
    res.json(summary || {});
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/analysis/strength-curve', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const data = await getStrengthCurveData(limit);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/analysis/compare-sword', async (req, res) => {
  try {
    const { strength, hardness, toughness } = req.body;
    if (strength === undefined || hardness === undefined || toughness === undefined) {
      return res.status(400).json({ error: '缺少性能参数' });
    }
    const matches = await compareWithSword(strength, hardness, toughness);
    res.json(matches);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
  console.log(`按 Ctrl+C 停止服务器`);
});
