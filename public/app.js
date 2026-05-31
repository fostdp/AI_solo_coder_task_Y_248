const canvas = document.getElementById('forgingCanvas');
const ctx = canvas.getContext('2d');
const strengthCanvas = document.getElementById('strengthCurve');
const strengthCtx = strengthCanvas.getContext('2d');
const carbonCanvas = document.getElementById('carbonChart');
const carbonCtx = carbonCanvas.getContext('2d');

const state = {
    isForging: false,
    isPaused: false,
    foldCount: 5,
    forgingTemp: 900,
    initialCarbon: 0.6,
    forgeSpeed: 1.0,
    hammerPosition: { y: 50 },
    hammerVelocity: 0,
    isHammering: false,
    currentPhase: 'idle',
    isFolding: false,
    foldAnimProgress: 0,
    animationFrame: null,
    lastTime: 0,
    sparks: [],
    smokeParticles: [],
    currentParamId: null,
    forging: null,
    forgingState: null,
    swords: [],
    matchedSword: null
};

const controls = {
    foldCount: document.getElementById('foldCount'),
    forgingTemp: document.getElementById('forgingTemp'),
    initialCarbon: document.getElementById('initialCarbon'),
    forgeSpeed: document.getElementById('forgeSpeed'),
    foldCountValue: document.getElementById('foldCountValue'),
    tempValue: document.getElementById('tempValue'),
    carbonValue: document.getElementById('carbonValue'),
    speedValue: document.getElementById('speedValue'),
    startBtn: document.getElementById('startBtn'),
    pauseBtn: document.getElementById('pauseBtn'),
    resetBtn: document.getElementById('resetBtn'),
    saveBtn: document.getElementById('saveBtn'),
    loadSnapshotsBtn: document.getElementById('loadSnapshotsBtn'),
    exportBtn: document.getElementById('exportBtn'),
    analyzeBtn: document.getElementById('analyzeBtn'),
    layerCount: document.getElementById('layerCount'),
    hammerCount: document.getElementById('hammerCount'),
    avgCarbon: document.getElementById('avgCarbon'),
    carbonUniformity: document.getElementById('carbonUniformity'),
    hardness: document.getElementById('hardness'),
    toughness: document.getElementById('toughness'),
    strength: document.getElementById('strength'),
    quality: document.getElementById('quality'),
    inclusion: document.getElementById('inclusion'),
    crackDamage: document.getElementById('crackDamage'),
    purity: document.getElementById('purity'),
    matchedSword: document.getElementById('matchedSword'),
    snapshotList: document.getElementById('snapshotList'),
    analysisResult: document.getElementById('analysisResult'),
    swordGallery: document.getElementById('swordGallery')
};

function initForging() {
    state.forging = AncientMetallurgy.createForging({
        initialCarbon: state.initialCarbon,
        forgingTemp: state.forgingTemp
    });
    state.forgingState = state.forging.getState();
}

function setupSliderListeners() {
    controls.foldCount.addEventListener('input', (e) => {
        state.foldCount = parseInt(e.target.value);
        controls.foldCountValue.textContent = state.foldCount;
    });
    controls.forgingTemp.addEventListener('input', (e) => {
        state.forgingTemp = parseInt(e.target.value);
        controls.tempValue.textContent = state.forgingTemp;
        if (!state.isForging && state.forging) {
            state.forging.heatTo(state.forgingTemp);
            state.forgingState = state.forging.getState();
            draw();
        }
    });
    controls.initialCarbon.addEventListener('input', (e) => {
        state.initialCarbon = parseFloat(e.target.value);
        controls.carbonValue.textContent = state.initialCarbon.toFixed(1);
        if (!state.isForging) {
            initForging();
            draw();
        }
    });
    controls.forgeSpeed.addEventListener('input', (e) => {
        state.forgeSpeed = parseFloat(e.target.value);
        controls.speedValue.textContent = state.forgeSpeed.toFixed(1);
    });
}

function setupButtonListeners() {
    controls.startBtn.addEventListener('click', startForging);
    controls.pauseBtn.addEventListener('click', togglePause);
    controls.resetBtn.addEventListener('click', resetForging);
    controls.saveBtn.addEventListener('click', saveSnapshot);
    controls.loadSnapshotsBtn.addEventListener('click', loadSnapshots);
    controls.exportBtn.addEventListener('click', exportCarbonData);
    controls.analyzeBtn.addEventListener('click', analyzeCarbonDistribution);
}

async function startForging() {
    if (state.isForging && !state.isPaused) return;
    if (!state.forging) initForging();
    if (!state.isPaused) {
        try {
            const response = await fetch('/api/forging-params', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ fold_count: state.foldCount, forging_temp: state.forgingTemp })
            });
            const data = await response.json();
            state.currentParamId = data.id;
        } catch (err) { console.error('保存参数失败:', err); }
    }
    state.isForging = true;
    state.isPaused = false;
    state.currentPhase = 'heating';
    state.isFolding = false;
    state.foldAnimProgress = 0;
    state.hammerPosition = { y: 50 };
    state.hammerVelocity = 0;
    state.lastTime = performance.now();
    controls.startBtn.disabled = true;
    controls.pauseBtn.disabled = false;
    animate();
}

function togglePause() {
    if (!state.isForging) return;
    state.isPaused = !state.isPaused;
    controls.pauseBtn.textContent = state.isPaused ? '继续' : '暂停';
    if (!state.isPaused) {
        state.lastTime = performance.now();
        animate();
    }
}

function resetForging() {
    state.isForging = false;
    state.isPaused = false;
    state.currentPhase = 'idle';
    state.isHammering = false;
    state.isFolding = false;
    state.foldAnimProgress = 0;
    state.sparks = [];
    state.smokeParticles = [];
    state.currentParamId = null;
    state.hammerPosition = { y: 50 };
    state.hammerVelocity = 0;
    initForging();
    if (state.animationFrame) cancelAnimationFrame(state.animationFrame);
    controls.startBtn.disabled = false;
    controls.pauseBtn.disabled = true;
    controls.pauseBtn.textContent = '暂停';
    controls.analysisResult.style.display = 'none';
    updateUI();
    draw();
    drawStrengthCurve();
    drawCarbonChart();
}

function updateHammer(deltaTime) {
    const gravity = 2000;
    const hammerSpeed = 1.5 * state.forgeSpeed;
    if (state.currentPhase === 'hammering') {
        if (!state.isHammering) {
            state.hammerVelocity = 0;
            state.isHammering = true;
        }
        state.hammerVelocity += gravity * deltaTime * hammerSpeed;
        state.hammerPosition.y += state.hammerVelocity * deltaTime;
        if (state.hammerPosition.y >= 320) {
            state.hammerPosition.y = 320;
            state.isHammering = false;
            state.forgingState = state.forging.hammer();
            const impactCount = Math.floor(8 + Math.random() * 12);
            for (let i = 0; i < impactCount; i++) {
                state.sparks.push({
                    x: 400 + (Math.random() - 0.5) * 200,
                    y: 320,
                    vx: (Math.random() - 0.5) * 350,
                    vy: -Math.random() * 250 - 80,
                    life: 0.4 + Math.random() * 0.6,
                    maxLife: 1,
                    size: 1.5 + Math.random() * 3
                });
            }
            if (state.forgingState.steelTemperature > 800) {
                for (let i = 0; i < 3; i++) {
                    state.smokeParticles.push({
                        x: 400 + (Math.random() - 0.5) * 150,
                        y: 310,
                        vx: (Math.random() - 0.5) * 30,
                        vy: -20 - Math.random() * 40,
                        life: 1 + Math.random() * 1,
                        maxLife: 2,
                        size: 5 + Math.random() * 10
                    });
                }
            }
            const hammerPerFold = 5;
            if (state.forgingState.hammerCount % hammerPerFold === 0 &&
                state.forgingState.currentFolds < state.foldCount) {
                state.currentPhase = 'folding';
                state.foldAnimProgress = 0;
            } else if (state.forgingState.currentFolds >= state.foldCount &&
                       state.forgingState.hammerCount >= state.foldCount * hammerPerFold) {
                state.currentPhase = 'complete';
            }
        }
    } else if (state.currentPhase === 'folding') {
        state.hammerPosition.y = 50;
        state.hammerVelocity = 0;
        state.foldAnimProgress += deltaTime * 2 * state.forgeSpeed;
        if (!state.isFolding && state.foldAnimProgress >= 0.5) {
            state.isFolding = true;
            state.forgingState = state.forging.fold();
            state.forging.recordHistory();
        }
        if (state.foldAnimProgress >= 1.0) {
            state.currentPhase = 'hammering';
            state.isFolding = false;
            state.foldAnimProgress = 0;
        }
    } else if (state.currentPhase === 'heating') {
        state.hammerPosition.y = 50;
        state.forging.heatTo(state.forgingTemp);
        state.forgingState = state.forging.getState();
        if (state.forgingState.steelTemperature >= state.forgingTemp * 0.95) {
            state.currentPhase = 'hammering';
        }
    } else if (state.currentPhase === 'complete') {
        state.hammerPosition.y = 50;
        state.isForging = false;
        controls.startBtn.disabled = false;
        controls.pauseBtn.disabled = true;
        state.forging.recordHistory();
        updateMatchedSword();
    }
}

function updateSparks(deltaTime) {
    state.sparks = state.sparks.filter(spark => {
        spark.life -= deltaTime;
        spark.x += spark.vx * deltaTime;
        spark.y += spark.vy * deltaTime;
        spark.vy += 600 * deltaTime;
        spark.vx *= 0.98;
        return spark.life > 0;
    });
    state.smokeParticles = state.smokeParticles.filter(p => {
        p.life -= deltaTime;
        p.x += p.vx * deltaTime;
        p.y += p.vy * deltaTime;
        p.size += deltaTime * 8;
        p.vx *= 0.97;
        return p.life > 0;
    });
}

function updateUI() {
    if (!state.forgingState) return;
    const s = state.forgingState;
    const m = s.mechanicalProps;
    controls.layerCount.textContent = s.layerCount;
    controls.hammerCount.textContent = s.hammerCount;
    controls.avgCarbon.textContent = m.avgCarbon.toFixed(2);
    controls.carbonUniformity.textContent = m.uniformity.toFixed(1);
    controls.hardness.textContent = m.hardness;
    controls.toughness.textContent = m.toughness;
    controls.strength.textContent = m.strength;
    controls.quality.textContent = m.quality;
    controls.inclusion.textContent = (s.inclusionConcentration * 100).toFixed(1) + '%';
    controls.crackDamage.textContent = s.crackDamage.toFixed(1) + '%';
    controls.purity.textContent = s.purity.toFixed(1) + '%';
}

function updateMatchedSword() {
    if (!state.forgingState) return;
    const m = state.forgingState.mechanicalProps;
    fetch('/api/analysis/compare-sword', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ strength: m.strength, hardness: m.hardness, toughness: m.toughness })
    })
    .then(r => r.json())
    .then(matches => {
        if (matches && matches.length > 0) {
            state.matchedSword = matches[0];
            controls.matchedSword.textContent = matches[0].name;
        }
    })
    .catch(() => {});
}

function draw() {
    if (!state.forgingState) {
        initForging();
        state.forgingState = state.forging.getState();
    }
    const s = state.forgingState;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawBackground();
    drawAnvil();
    drawSmoke();
    drawSteel(s);
    drawCracks(s);
    drawHeatGlow(s);
    drawFoldAnimation(s);
    drawHammer();
    drawSparks();
    drawOverlay(s);
}

function drawBackground() {
    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, '#0a0503');
    gradient.addColorStop(1, '#1a0f08');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(255, 100, 0, 0.02)';
    ctx.fillRect(200, 280, 400, 120);
}

function drawAnvil() {
    const anvilY = 380;
    ctx.fillStyle = '#3a3a3a';
    ctx.fillRect(250, anvilY, 300, 30);
    const anvilTopGrad = ctx.createLinearGradient(250, anvilY, 250, anvilY + 5);
    anvilTopGrad.addColorStop(0, '#777');
    anvilTopGrad.addColorStop(1, '#555');
    ctx.fillStyle = anvilTopGrad;
    ctx.fillRect(250, anvilY, 300, 5);
    ctx.fillStyle = '#2a2a2a';
    ctx.fillRect(300, anvilY + 30, 40, 80);
    ctx.fillRect(460, anvilY + 30, 40, 80);
    ctx.fillRect(280, anvilY + 100, 240, 20);
    ctx.fillStyle = '#222';
    ctx.fillRect(285, anvilY + 100, 230, 5);
}

function drawSteel(s) {
    const steelY = 330;
    const steelHeight = 50;
    const steelWidth = 300;
    const steelX = 250;
    const maxVisible = 32;
    const visibleLayers = s.layers.slice(0, maxVisible);
    const layerHeight = steelHeight / visibleLayers.length;
    visibleLayers.forEach((carbon, i) => {
        const color = getCarbonColor(carbon, s.steelTemperature);
        ctx.fillStyle = color;
        ctx.fillRect(steelX, steelY + i * layerHeight, steelWidth, layerHeight + 0.5);
        if (i > 0 && i < visibleLayers.length) {
            ctx.strokeStyle = 'rgba(0,0,0,0.15)';
            ctx.lineWidth = 0.5;
            ctx.beginPath();
            ctx.moveTo(steelX, steelY + i * layerHeight);
            ctx.lineTo(steelX + steelWidth, steelY + i * layerHeight);
            ctx.stroke();
        }
    });
    if (s.layers.length > maxVisible) {
        ctx.fillStyle = 'rgba(255,215,0,0.3)';
        ctx.fillRect(steelX + steelWidth - 2, steelY, 2, steelHeight);
    }
    const borderAlpha = s.steelTemperature > 700 ? 0.5 : 0.2;
    ctx.strokeStyle = s.steelTemperature > 700 ? 
        `rgba(255, 150, 0, ${borderAlpha})` : `rgba(100, 100, 100, ${borderAlpha})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(steelX, steelY, steelWidth, steelHeight);
}

function drawCracks(s) {
    if (s.cracks.length === 0) return;
    s.cracks.forEach((crack, idx) => {
        crack.age = (crack.age || 0) + 0.01;
        const alpha = Math.min(0.9, 0.3 + crack.age * 0.5);
        ctx.strokeStyle = `rgba(40, 30, 20, ${alpha})`;
        ctx.lineWidth = 1.2 + crack.age * 0.3;
        ctx.beginPath();
        ctx.moveTo(crack.x, crack.y);
        const endX = crack.x + Math.cos(crack.angle) * crack.length;
        const endY = crack.y + Math.sin(crack.angle) * crack.length;
        const midX = (crack.x + endX) / 2 + Math.sin(crack.age * 10) * 3;
        const midY = (crack.y + endY) / 2 + Math.cos(crack.age * 10) * 3;
        ctx.quadraticCurveTo(midX, midY, endX, endY);
        ctx.stroke();
        ctx.strokeStyle = `rgba(80, 60, 40, ${alpha * 0.5})`;
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.moveTo(endX, endY);
        const branchLen = crack.length * 0.3;
        ctx.lineTo(endX + Math.cos(crack.angle + 0.5) * branchLen,
                    endY + Math.sin(crack.angle + 0.5) * branchLen);
        ctx.stroke();
    });
}

function drawHeatGlow(s) {
    if (s.steelTemperature <= 700) return;
    const steelX = 250, steelY = 330, steelWidth = 300, steelHeight = 50;
    const heatGlow = ctx.createRadialGradient(
        steelX + steelWidth / 2, steelY + steelHeight / 2, 0,
        steelX + steelWidth / 2, steelY + steelHeight / 2, 200
    );
    const glowIntensity = Math.min((s.steelTemperature - 700) / 600, 1);
    heatGlow.addColorStop(0, `rgba(255, 100, 0, ${0.25 * glowIntensity})`);
    heatGlow.addColorStop(1, 'rgba(255, 50, 0, 0)');
    ctx.fillStyle = heatGlow;
    ctx.fillRect(steelX - 100, steelY - 100, steelWidth + 200, steelHeight + 200);
}

function drawFoldAnimation(s) {
    if (state.currentPhase !== 'folding') return;
    const p = state.foldAnimProgress;
    const steelX = 250, steelY = 330, steelWidth = 300, steelHeight = 50;
    ctx.save();
    ctx.globalAlpha = 0.6;
    const foldOffset = Math.sin(p * Math.PI) * 40;
    const halfW = steelWidth / 2;
    const foldDir = s.currentFolds % 2 === 0 ? 1 : -1;
    ctx.strokeStyle = '#ffd700';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    const foldX = foldDir > 0 ? steelX + halfW : steelX;
    ctx.moveTo(foldX, steelY - foldOffset);
    ctx.lineTo(foldX, steelY + steelHeight + foldOffset);
    ctx.stroke();
    ctx.setLineDash([]);
    const arrowX = foldDir > 0 ? steelX + halfW - 30 : steelX + halfW + 30;
    const arrowY = steelY + steelHeight / 2;
    ctx.fillStyle = '#ffd700';
    ctx.beginPath();
    ctx.moveTo(arrowX + foldDir * 15, arrowY);
    ctx.lineTo(arrowX - foldDir * 5, arrowY - 8);
    ctx.lineTo(arrowX - foldDir * 5, arrowY + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd700';
    ctx.font = 'bold 12px Microsoft YaHei';
    ctx.textAlign = 'center';
    ctx.fillText(`第${s.currentFolds + 1}次折叠`, steelX + steelWidth / 2, steelY - 15);
    ctx.restore();
}

function drawHammer() {
    const hammerX = 400;
    const hammerY = state.hammerPosition.y;
    ctx.fillStyle = '#5c4033';
    const handleGrad = ctx.createLinearGradient(hammerX - 6, hammerY, hammerX + 6, hammerY);
    handleGrad.addColorStop(0, '#4a3020');
    handleGrad.addColorStop(0.5, '#6b4c33');
    handleGrad.addColorStop(1, '#4a3020');
    ctx.fillStyle = handleGrad;
    ctx.fillRect(hammerX - 6, hammerY, 12, 120);
    ctx.fillStyle = '#3a2515';
    ctx.fillRect(hammerX - 6, hammerY + 118, 12, 5);
    const headGrad = ctx.createLinearGradient(hammerX - 50, hammerY - 40, hammerX + 50, hammerY + 10);
    headGrad.addColorStop(0, '#5a5a5a');
    headGrad.addColorStop(0.3, '#7a7a7a');
    headGrad.addColorStop(0.7, '#6a6a6a');
    headGrad.addColorStop(1, '#4a4a4a');
    ctx.fillStyle = headGrad;
    ctx.fillRect(hammerX - 50, hammerY - 40, 100, 50);
    ctx.fillStyle = '#888';
    ctx.fillRect(hammerX - 50, hammerY - 40, 100, 6);
    ctx.fillStyle = '#444';
    ctx.fillRect(hammerX - 50, hammerY + 4, 100, 6);
    ctx.fillStyle = '#7a5a3a';
    ctx.beginPath();
    ctx.ellipse(hammerX, hammerY - 15, 45, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.beginPath();
    ctx.ellipse(hammerX, hammerY - 20, 30, 8, 0, 0, Math.PI * 2);
    ctx.fill();
}

function drawSparks() {
    state.sparks.forEach(spark => {
        const alpha = spark.life / spark.maxLife;
        const size = spark.size * alpha;
        const temp = spark.life / spark.maxLife;
        const r = 255;
        const g = Math.floor(80 + temp * 170);
        const b = Math.floor(temp * 50);
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
        ctx.beginPath();
        ctx.arc(spark.x, spark.y, size, 0, Math.PI * 2);
        ctx.fill();
        if (alpha > 0.5) {
            ctx.fillStyle = `rgba(255, 255, 200, ${alpha * 0.5})`;
            ctx.beginPath();
            ctx.arc(spark.x, spark.y, size * 0.3, 0, Math.PI * 2);
            ctx.fill();
        }
    });
}

function drawSmoke() {
    state.smokeParticles.forEach(p => {
        const alpha = (p.life / p.maxLife) * 0.15;
        ctx.fillStyle = `rgba(150, 140, 130, ${alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
    });
}

function drawOverlay(s) {
    ctx.fillStyle = '#c9a86c';
    ctx.font = 'bold 16px Microsoft YaHei';
    let phaseText = '';
    switch (state.currentPhase) {
        case 'idle': phaseText = '准备就绪'; break;
        case 'heating': phaseText = '🔥 加热中...'; break;
        case 'hammering': phaseText = '⚒️ 锻打中...'; break;
        case 'folding': phaseText = '🔄 折叠中...'; break;
        case 'complete': phaseText = '✅ 锻造完成!'; break;
    }
    ctx.fillText(phaseText, 30, 40);
    ctx.fillText(`折叠进度: ${s.currentFolds}/${state.foldCount}`, 30, 65);
    ctx.fillText(`温度: ${Math.round(s.steelTemperature)}°C`, 30, 90);
    ctx.fillText(`层数: ${s.layerCount}`, 30, 115);
    if (state.isForging && s.isBrittle) {
        ctx.fillStyle = '#ff4444';
        ctx.font = 'bold 14px Microsoft YaHei';
        ctx.fillText('⚠️ 温度过低！有开裂风险！', 30, 145);
    }
    if (s.crackDamage > 20) {
        ctx.fillStyle = '#ff6600';
        ctx.font = 'bold 14px Microsoft YaHei';
        ctx.fillText(`裂纹损伤: ${s.crackDamage.toFixed(1)}%`, 30, 170);
    }
    ctx.fillStyle = '#4caf50';
    ctx.font = '14px Microsoft YaHei';
    ctx.fillText(`纯净度: ${s.purity.toFixed(1)}%`, 30, 195);
    if (state.matchedSword) {
        ctx.fillStyle = '#ffd700';
        ctx.font = 'bold 13px Microsoft YaHei';
        ctx.fillText(`⚔️ 近似: ${state.matchedSword.name}`, 30, 220);
    }
}

function getCarbonColor(carbon, temperature) {
    const nc = Math.max(0, Math.min(1, carbon / 1.5));
    if (temperature > 900) {
        const i = Math.min((temperature - 900) / 400, 1);
        return `rgb(${Math.floor(200 + i * 55)}, ${Math.floor(80 + i * 100)}, ${Math.floor(20 + i * 30)})`;
    } else if (temperature > 700) {
        const i = (temperature - 700) / 200;
        return `rgb(${Math.floor(100 + i * 100)}, ${Math.floor(60 + i * 20)}, ${Math.floor(40 + i * -20)})`;
    } else {
        const gb = 80 + nc * 60;
        const gv = Math.floor(gb + (temperature / 700) * 30);
        return `rgb(${gv}, ${gv - 10}, ${gv - 20})`;
    }
}

function drawStrengthCurve() {
    const w = strengthCanvas.width;
    const h = strengthCanvas.height;
    const padding = 40;
    strengthCtx.clearRect(0, 0, w, h);
    strengthCtx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    strengthCtx.fillRect(0, 0, w, h);
    const history = state.forging ? state.forging.getHistory() : null;
    if (!history || history.records.length < 2) {
        strengthCtx.fillStyle = '#888';
        strengthCtx.font = '14px Microsoft YaHei';
        strengthCtx.textAlign = 'center';
        strengthCtx.fillText('开始锻造后显示强度曲线', w / 2, h / 2);
        return;
    }
    const records = history.records;
    const maxStrength = Math.max(...records.map(r => r.mechanicalProps.strength), 50);
    const minStrength = Math.min(...records.map(r => r.mechanicalProps.strength), 0);
    const range = maxStrength - minStrength || 1;
    const chartW = w - padding * 2;
    const chartH = h - padding * 2;
    strengthCtx.strokeStyle = '#5a3a1a';
    strengthCtx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
        const y = padding + (chartH / 4) * i;
        strengthCtx.beginPath();
        strengthCtx.moveTo(padding, y);
        strengthCtx.lineTo(w - padding, y);
        strengthCtx.stroke();
        strengthCtx.fillStyle = '#888';
        strengthCtx.font = '10px Consolas';
        strengthCtx.textAlign = 'right';
        strengthCtx.fillText(Math.round(maxStrength - (range / 4) * i), padding - 5, y + 3);
    }
    const points = records.map((r, i) => ({
        x: padding + (i / (records.length - 1)) * chartW,
        y: padding + chartH - ((r.mechanicalProps.strength - minStrength) / range) * chartH,
        strength: r.mechanicalProps.strength,
        fold: r.foldIndex
    }));
    strengthCtx.strokeStyle = '#ff6b35';
    strengthCtx.lineWidth = 2.5;
    strengthCtx.beginPath();
    points.forEach((p, i) => {
        if (i === 0) strengthCtx.moveTo(p.x, p.y);
        else strengthCtx.lineTo(p.x, p.y);
    });
    strengthCtx.stroke();
    const gradient = strengthCtx.createLinearGradient(0, padding, 0, h - padding);
    gradient.addColorStop(0, 'rgba(255, 107, 53, 0.3)');
    gradient.addColorStop(1, 'rgba(255, 107, 53, 0)');
    strengthCtx.fillStyle = gradient;
    strengthCtx.beginPath();
    strengthCtx.moveTo(points[0].x, h - padding);
    points.forEach(p => strengthCtx.lineTo(p.x, p.y));
    strengthCtx.lineTo(points[points.length - 1].x, h - padding);
    strengthCtx.closePath();
    strengthCtx.fill();
    points.forEach(p => {
        strengthCtx.fillStyle = '#ffd700';
        strengthCtx.beginPath();
        strengthCtx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        strengthCtx.fill();
    });
    strengthCtx.fillStyle = '#c9a86c';
    strengthCtx.font = '11px Microsoft YaHei';
    strengthCtx.textAlign = 'center';
    strengthCtx.fillText('折叠次数', w / 2, h - 5);
    strengthCtx.save();
    strengthCtx.translate(12, h / 2);
    strengthCtx.rotate(-Math.PI / 2);
    strengthCtx.fillText('强度', 0, 0);
    strengthCtx.restore();
}

function drawCarbonChart() {
    const w = carbonCanvas.width;
    const h = carbonCanvas.height;
    const padding = 40;
    carbonCtx.clearRect(0, 0, w, h);
    carbonCtx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    carbonCtx.fillRect(0, 0, w, h);
    if (!state.forgingState || state.forgingState.layers.length === 0) {
        carbonCtx.fillStyle = '#888';
        carbonCtx.font = '14px Microsoft YaHei';
        carbonCtx.textAlign = 'center';
        carbonCtx.fillText('开始锻造后显示碳分布', w / 2, h / 2);
        return;
    }
    const layers = state.forgingState.layers;
    const maxVisible = 40;
    const visibleLayers = layers.slice(0, maxVisible);
    const chartW = w - padding * 2;
    const chartH = h - padding * 2;
    const barWidth = Math.max(2, chartW / visibleLayers.length - 1);
    const maxCarbon = 1.5;
    carbonCtx.strokeStyle = '#5a3a1a';
    carbonCtx.lineWidth = 1;
    for (let i = 0; i <= 3; i++) {
        const y = padding + (chartH / 3) * i;
        carbonCtx.beginPath();
        carbonCtx.moveTo(padding, y);
        carbonCtx.lineTo(w - padding, y);
        carbonCtx.stroke();
        carbonCtx.fillStyle = '#888';
        carbonCtx.font = '10px Consolas';
        carbonCtx.textAlign = 'right';
        carbonCtx.fillText((maxCarbon - (maxCarbon / 3) * i).toFixed(1) + '%', padding - 5, y + 3);
    }
    const avgCarbon = visibleLayers.reduce((a, b) => a + b, 0) / visibleLayers.length;
    const avgY = padding + chartH - (avgCarbon / maxCarbon) * chartH;
    carbonCtx.strokeStyle = 'rgba(255, 215, 0, 0.5)';
    carbonCtx.lineWidth = 1;
    carbonCtx.setLineDash([5, 3]);
    carbonCtx.beginPath();
    carbonCtx.moveTo(padding, avgY);
    carbonCtx.lineTo(w - padding, avgY);
    carbonCtx.stroke();
    carbonCtx.setLineDash([]);
    visibleLayers.forEach((carbon, i) => {
        const barHeight = (carbon / maxCarbon) * chartH;
        const x = padding + (i / visibleLayers.length) * chartW;
        const y = padding + chartH - barHeight;
        const intensity = carbon / maxCarbon;
        const r = Math.floor(100 + intensity * 155);
        const g = Math.floor(60 + intensity * 60);
        const b = Math.floor(40 + intensity * 40);
        carbonCtx.fillStyle = `rgb(${r}, ${g}, ${b})`;
        carbonCtx.fillRect(x, y, barWidth, barHeight);
    });
    carbonCtx.fillStyle = '#c9a86c';
    carbonCtx.font = '11px Microsoft YaHei';
    carbonCtx.textAlign = 'center';
    carbonCtx.fillText('层序号', w / 2, h - 5);
    carbonCtx.save();
    carbonCtx.translate(12, h / 2);
    carbonCtx.rotate(-Math.PI / 2);
    carbonCtx.fillText('含碳量', 0, 0);
    carbonCtx.restore();
}

function animate(currentTime) {
    if (!state.isForging || state.isPaused) {
        draw();
        return;
    }
    const deltaTime = Math.min((currentTime - state.lastTime) / 1000, 0.1);
    state.lastTime = currentTime;
    updateHammer(deltaTime);
    updateSparks(deltaTime);
    if (state.currentPhase === 'hammering' || state.currentPhase === 'heating') {
        state.forging.cool(3 * deltaTime);
        state.forgingState = state.forging.getState();
    }
    updateUI();
    draw();
    if (state.forging && state.forging.getHistory().records.length > 0) {
        drawStrengthCurve();
    }
    drawCarbonChart();
    if (state.isForging && !state.isPaused) {
        state.animationFrame = requestAnimationFrame(animate);
    }
}

async function saveSnapshot() {
    if (!state.forgingState) return;
    try {
        const s = state.forgingState;
        const carbonStats = state.forging.getCarbonStats();
        const historyRecords = state.forging.getHistory().records;
        const strengthHistory = state.forging.getHistory().getStrengthHistory();
        const snapshot = {
            layerCount: s.layerCount,
            carbonDistribution: s.layers,
            hardness: s.mechanicalProps.hardness,
            toughness: s.mechanicalProps.toughness,
            strength: s.mechanicalProps.strength,
            avgCarbon: s.mechanicalProps.avgCarbon,
            carbonUniformity: s.mechanicalProps.uniformity,
            inclusionConcentration: s.inclusionConcentration,
            crackDamage: s.crackDamage,
            purity: s.purity,
            forgingTemp: s.steelTemperature,
            foldCount: state.foldCount,
            currentFolds: s.currentFolds,
            hammerCount: s.hammerCount,
            carbonStats: carbonStats,
            strengthHistory: strengthHistory
        };
        const response = await fetch('/api/steel-snapshots', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                paramId: state.currentParamId,
                snapshot: snapshot,
                history: historyRecords
            })
        });
        const data = await response.json();
        alert(`快照保存成功！ID: ${data.id}`);
        loadSnapshots();
    } catch (err) {
        console.error('保存快照失败:', err);
        alert('保存快照失败');
    }
}

async function loadSnapshots() {
    try {
        const response = await fetch('/api/steel-snapshots');
        const snapshots = await response.json();
        if (snapshots.length === 0) {
            controls.snapshotList.innerHTML = '<p style="color: #888; padding: 10px;">暂无快照记录</p>';
            return;
        }
        let html = '';
        snapshots.forEach(snap => {
            const date = new Date(snap.created_at).toLocaleString();
            html += `
                <div class="snapshot-item" style="padding: 10px; border-bottom: 1px solid #3a2a1a;">
                    <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
                        <strong>#${snap.id}</strong>
                        <span style="color: #888; font-size: 12px;">${date}</span>
                    </div>
                    <div style="font-size: 12px; color: #aaa;">
                        层数: ${snap.layer_count} | 强度: ${snap.strength} | 纯净度: ${snap.purity?.toFixed(0) || '-'}%
                    </div>
                    <div style="font-size: 11px; color: #666;">
                        温度: ${snap.forging_temp}°C | 折叠: ${snap.current_folds || 0}/${snap.fold_count || '-'}
                    </div>
                    <button onclick="loadSnapshot(${snap.id})" 
                            style="margin-top: 5px; padding: 4px 10px; font-size: 11px; 
                                   background: #5a3a1a; color: #c9a86c; border: none; border-radius: 3px; cursor: pointer;">
                        载入
                    </button>
                </div>
            `;
        });
        controls.snapshotList.innerHTML = html;
    } catch (err) { console.error('加载快照失败:', err); }
}

function loadSnapshot(id) {
    fetch(`/api/steel-snapshots/${id}`)
        .then(res => res.json())
        .then(snap => {
            if (snap && snap.carbon_distribution) {
                state.forging = AncientMetallurgy.createForging({
                    initialCarbon: snap.carbon_distribution,
                    forgingTemp: snap.forging_temp || 900
                });
                state.forging.inclusionConcentration = snap.inclusion_concentration || 1.0;
                state.forging.crackDamage = snap.crack_damage || 0;
                state.forging.currentFolds = snap.current_folds || 0;
                state.forging.hammerCount = snap.hammer_count || 0;
                state.forging.layers = [...snap.carbon_distribution];
                state.forgingState = state.forging.getState();
                updateUI();
                draw();
                drawStrengthCurve();
                drawCarbonChart();
                updateMatchedSword();
                alert(`快照 #${id} 已载入`);
            }
        })
        .catch(err => { console.error('载入快照失败:', err); alert('载入快照失败'); });
}

function analyzeCarbonDistribution() {
    if (!state.forging) { alert('请先开始锻造或载入快照'); return; }
    const stats = state.forging.getCarbonStats();
    const props = state.forging.getMechanicalProperties();
    const history = state.forging.getHistory();
    let historyHtml = '';
    if (history.records.length > 0) {
        historyHtml = `
            <div style="margin-top: 10px; padding: 8px; background: rgba(0,0,0,0.3); border-radius: 4px;">
                <strong>📜 锻造历史 (${history.records.length} 条)</strong>
                <div style="margin-top: 5px; font-size: 12px;">
                    强度: ${history.records[0]?.mechanicalProps.strength || '-'} → ${history.getLast()?.mechanicalProps.strength || '-'}
                </div>
            </div>
        `;
    }
    controls.analysisResult.innerHTML = `
        <h4 style="color: #ffd700; margin-bottom: 10px;">📊 碳分布分析报告</h4>
        <div style="margin-bottom: 6px;"><strong>层数:</strong> ${stats.totalLayers}</div>
        <div style="margin-bottom: 6px;"><strong>范围:</strong> ${stats.min}% - ${stats.max}%</div>
        <div style="margin-bottom: 6px;"><strong>均值:</strong> ${stats.avg}%</div>
        <div style="margin-bottom: 6px;"><strong>标准差:</strong> ${stats.stdDev}</div>
        <div style="margin-bottom: 6px;"><strong>均匀度:</strong> ${stats.uniformity}%</div>
        <div style="margin-bottom: 6px;"><strong>偏析:</strong> 
            ${parseFloat(stats.stdDev) < 0.05 ? '✅ 均匀' : parseFloat(stats.stdDev) < 0.15 ? '⚠️ 轻度' : '❌ 严重'}
        </div>
        <hr style="border-color: #5a3a1a; margin: 8px 0;">
        <div style="margin-bottom: 6px;"><strong>纯净度:</strong> ${props.purity.toFixed(1)}%</div>
        <div style="margin-bottom: 6px;"><strong>裂纹:</strong> ${(state.forgingState?.crackDamage || 0).toFixed(1)}%</div>
        <div style="margin-top: 8px; padding: 8px; background: rgba(0,0,0,0.3); border-radius: 4px;">
            ${state.forging.generateQualityComment().join('<br>')}
        </div>
        ${historyHtml}
    `;
    controls.analysisResult.style.display = 'block';
}

function exportCarbonData() {
    if (!state.forging) { alert('请先开始锻造或载入快照'); return; }
    const stats = state.forging.getCarbonStats();
    const props = state.forging.getMechanicalProperties();
    const history = state.forging.getHistory();
    const exportData = {
        exportTime: new Date().toISOString(),
        forgingParameters: { foldCount: state.foldCount, forgingTemp: state.forgingTemp, initialCarbon: state.initialCarbon },
        mechanicalProperties: props,
        metallurgicalState: {
            inclusionConcentration: state.forgingState?.inclusionConcentration || 1.0,
            crackDamage: state.forgingState?.crackDamage || 0,
            layerCount: state.forgingState?.layerCount || 0
        },
        carbonStatistics: stats,
        carbonDistribution: state.forgingState?.layers || [],
        qualityAssessment: state.forging.generateQualityComment(),
        forgingHistory: history.exportJSON()
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `steel_analysis_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    let csvContent = 'Layer,CarbonContent(%)\n';
    (state.forgingState?.layers || []).forEach((c, i) => { csvContent += `${i + 1},${c.toFixed(4)}\n`; });
    const csvBlob = new Blob([csvContent], { type: 'text/csv' });
    const csvUrl = URL.createObjectURL(csvBlob);
    const csvA = document.createElement('a');
    csvA.href = csvUrl;
    csvA.download = `carbon_distribution_${Date.now()}.csv`;
    document.body.appendChild(csvA);
    csvA.click();
    document.body.removeChild(csvA);
    URL.revokeObjectURL(csvUrl);
    alert('数据导出成功！');
}

async function loadSwordGallery() {
    try {
        const response = await fetch('/api/ancient-swords');
        const swords = await response.json();
        state.swords = swords;
        renderSwordGallery(swords);
    } catch (err) {
        console.error('加载刀剑数据失败:', err);
        controls.swordGallery.innerHTML = '<p class="empty-text">加载失败</p>';
    }
}

function renderSwordGallery(swords) {
    controls.swordGallery.innerHTML = swords.map(sword => `
        <div class="sword-card" onclick="applySwordParams(${sword.id})">
            <div class="sword-name">${sword.name}</div>
            <div class="sword-era">${sword.era} · ${sword.region}</div>
            <div class="sword-stats">
                <span>强度 ${sword.strength}</span>
                <span>硬度 ${sword.hardness}</span>
                <span>韧性 ${sword.toughness}</span>
                <span>折叠 ${sword.fold_count}次</span>
            </div>
            <div class="sword-bar"><div class="sword-bar-fill" style="width: ${sword.strength}%; background: linear-gradient(90deg, #ff6b35, #ffd700);"></div></div>
            <div class="sword-desc">${sword.description || ''}</div>
        </div>
    `).join('');
}

function applySwordParams(id) {
    const sword = state.swords.find(s => s.id === id);
    if (!sword) return;
    state.foldCount = Math.min(30, sword.fold_count);
    state.forgingTemp = sword.forging_temp;
    state.initialCarbon = sword.carbon_content;
    controls.foldCount.value = state.foldCount;
    controls.foldCountValue.textContent = state.foldCount;
    controls.forgingTemp.value = state.forgingTemp;
    controls.tempValue.textContent = state.forgingTemp;
    controls.initialCarbon.value = state.initialCarbon;
    controls.carbonValue.textContent = state.initialCarbon.toFixed(1);
    initForging();
    updateUI();
    draw();
    drawStrengthCurve();
    drawCarbonChart();
}

function init() {
    initForging();
    setupSliderListeners();
    setupButtonListeners();
    updateUI();
    draw();
    drawStrengthCurve();
    drawCarbonChart();
    loadSnapshots();
    loadSwordGallery();
}

window.loadSnapshot = loadSnapshot;
window.applySwordParams = applySwordParams;

document.addEventListener('DOMContentLoaded', init);
