// js/game/game.js

import { MazeEnvironment, ACTIONS } from './environment.js';
import { setActiveMap } from './maze.js';
import { QLearningAgent } from '../ai/qlearning.js';
import { StorageManager } from '../storage/storage.js';

const ACTION_LABELS = ['⬆ UP (0)', '⬇ DOWN (1)', '⬅ LEFT (2)', '➡ RIGHT (3)'];

export class GameController {
    constructor(callbacks = {}) {
        this.callbacks = callbacks;

        this.env = new MazeEnvironment(450);
        this.agent = new QLearningAgent({
            alpha: 0.1,
            gamma: 0.95,
            epsilon: 1.0,
            epsilonMin: 0.05,
            epsilonDecay: 0.9985
        });

        this.statistics = {
            rewardHistory: [],
            winHistory: [],
            getMovingAverage(n = 100) {
                if (this.rewardHistory.length === 0) return 0;
                const slice = this.rewardHistory.slice(-n);
                return slice.reduce((a, b) => a + b, 0) / slice.length;
            },
            getSuccessRate() {
                if (this.winHistory.length === 0) return 0;
                const wins = this.winHistory.reduce((a, b) => a + b, 0);
                return (wins / this.winHistory.length) * 100;
            }
        };

        this.mode = 'IDLE'; // IDLE | TRAINING | PAUSED | WATCHING | MANUAL
        this.trainSpeed = 'turbo'; // 'visual' | 'normal' | 'turbo'
        this.animFrameId = null;
        this.watchTimer = null;
        this.visualTrainTimer = null;
        this.lastDecision = null;
        this.lastFinishedReward = 0;

        this.bindKeyboard();
    }

    setTrainingSpeed(speed) {
        this.trainSpeed = speed;
        this.emitStatus(`Training speed: ${speed.toUpperCase()}`);
        if (this.mode === 'TRAINING') {
            this.pauseTraining();
            this.startTraining();
        }
    }

    emitRender(decision = this.lastDecision) {
        this.lastDecision = decision;
        if (this.callbacks.onRender) {
            try {
                this.callbacks.onRender(this.env, decision);
            } catch (err) {
                console.warn('Render warning:', err);
            }
        }
    }

    emitStats() {
        // Cập nhật trực tiếp toàn bộ Dashboard & Biểu đồ bên phải để đảm bảo không bao giờ lỗi
        this.syncRightDashboardUI();
        this.drawLearningChart();
    }

    syncRightDashboardUI() {
        const setText = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };

        // 1. Cập nhật Rescue Status & Cổng A+
        const st = this.env.state || {};
        const members = [
            { id: 'status-H1', rescued: !!st.rescuedHaTrang },
            { id: 'status-H2', rescued: !!st.rescuedUyenNhi },
            { id: 'status-H3', rescued: !!st.rescuedQuynhAnh },
            { id: 'status-H4', rescued: !!st.rescuedHaiAnh },
            { id: 'status-H5', rescued: !!st.rescuedToQuan }
        ];
        let rescuedCount = 0;
        members.forEach((m) => {
            if (m.rescued) rescuedCount++;
            const badge = document.getElementById(m.id);
            if (badge) {
                badge.textContent = m.rescued ? 'Rescued ✓' : 'Waiting...';
                badge.className = `member-badge ${m.rescued ? 'rescued' : 'waiting'}`;
            }
        });

        setText('rescue-progress-text', `${rescuedCount}/5`);
        const fill = document.getElementById('rescue-progress-fill');
        if (fill) fill.style.width = `${(rescuedCount / 5) * 100}%`;

        const gate = document.getElementById('gate-aplus-status');
        if (gate) {
            const unlocked = rescuedCount === 5;
            gate.textContent = unlocked ? 'A+ UNLOCKED 🔓' : 'A+ LOCKED 🔒';
            gate.className = `item-pill ${unlocked ? 'unlocked' : 'locked'}`;
        }

        // 2. Cập nhật AI Brain (Q-Values)
        const stateStr = this.agent.encodeState(st);
        setText('brain-current-state', stateStr);

        const qVals = this.lastDecision?.qValues || this.agent.getQValues(stateStr);
        const rowIds = ['q-row-up', 'q-row-down', 'q-row-left', 'q-row-right'];
        const valIds = ['q-val-up', 'q-val-down', 'q-val-left', 'q-val-right'];

        valIds.forEach((id, idx) => {
            setText(id, (qVals[idx] ?? 0).toFixed(3));
            const row = document.getElementById(rowIds[idx]);
            if (row) {
                row.classList.toggle('active-action', this.lastDecision?.action === idx);
            }
        });

        if (this.lastDecision) {
            const actName = ACTION_LABELS[this.lastDecision.action] || '—';
            setText('brain-selected-action', `${actName} (${this.lastDecision.mode})`);
        } else {
            setText('brain-selected-action', '—');
        }
        setText('brain-max-q', Math.max(...qVals).toFixed(3));

        // 3. Cập nhật Training Statistics
        setText('stat-episode', this.agent.episodes);
        setText('stat-epsilon', this.agent.policy.epsilon.toFixed(4));
        setText('stat-last-reward', this.agent.episodes > 0 ? this.lastFinishedReward : this.env.totalReward);

        if (this.statistics.rewardHistory.length > 0) {
            setText('stat-avg-reward', this.statistics.getMovingAverage(100).toFixed(1));
            setText('stat-success-rate', `${this.statistics.getSuccessRate().toFixed(1)}%`);
        } else {
            setText('stat-avg-reward', '—');
            setText('stat-success-rate', 'N/A');
        }

        setText('stat-steps', `${this.env.steps} / ${this.env.maxSteps || 450}`);
        setText('stat-states', this.agent.getStateCount());
    }

    drawLearningChart() {
        const canvas = document.getElementById('learningChart');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;

        ctx.clearRect(0, 0, w, h);

        // Nền nhẹ và đường trục 0
        ctx.fillStyle = '#fff5f8';
        ctx.fillRect(0, 0, w, h);

        const rewards = this.statistics.rewardHistory;
        if (!rewards || rewards.length === 0) return;

        // Lấy tối đa 250 điểm gần nhất để biểu đồ luôn rõ nét
        const maxPoints = 250;
        const step = Math.max(1, Math.floor(rewards.length / maxPoints));
        const sampled = [];
        for (let i = 0; i < rewards.length; i += step) {
            sampled.push({ val: rewards[i], win: this.statistics.winHistory[i] === 1 });
        }

        const minVal = Math.min(-250, ...sampled.map((d) => d.val));
        const maxVal = Math.max(360, ...sampled.map((d) => d.val));
        const range = maxVal - minVal || 1;
        const padX = 12;
        const padY = 14;

        const toY = (v) => padY + ((maxVal - v) / range) * (h - 2 * padY);

        // Vẽ đường mốc 0
        const zeroY = toY(0);
        ctx.strokeStyle = 'rgba(244, 114, 182, 0.35)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(padX, zeroY);
        ctx.lineTo(w - padX, zeroY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Vẽ đường nối Reward
        ctx.strokeStyle = '#ec4899';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        sampled.forEach((d, i) => {
            const x = padX + (i / Math.max(1, sampled.length - 1)) * (w - 2 * padX);
            const y = toY(d.val);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });
        ctx.stroke();

        // Chấm xanh cho các Episode thắng cuộc
        sampled.forEach((d, i) => {
            if (d.win) {
                const x = padX + (i / Math.max(1, sampled.length - 1)) * (w - 2 * padX);
                const y = toY(d.val);
                ctx.fillStyle = '#10b981';
                ctx.beginPath();
                ctx.arc(x, y, 2.3, 0, Math.PI * 2);
                ctx.fill();
            }
        });
    }

    emitLog(msg) {
        if (this.callbacks.onLog) {
            this.callbacks.onLog(msg);
        }
    }

    emitStatus(msg) {
        if (this.callbacks.onStatus) {
            this.callbacks.onStatus(msg);
        }
    }

    recordEpisodeToStats(reward, win) {
        this.lastFinishedReward = reward;
        this.statistics.rewardHistory.push(reward);
        this.statistics.winHistory.push(win ? 1 : 0);
    }

    startTraining() {
        if (this.mode === 'TRAINING') return;
        this.stopAllLoops();
        this.mode = 'TRAINING';

        // CHẾ ĐỘ 1: TRỰC QUAN TỪNG BƯỚC (Thấy rõ Agent dò đường, đi sai, đụng tường, dính bẫy)
        if (this.trainSpeed === 'visual') {
            this.env.reset();
            this.emitStatus('Visual Training (Step-by-step): Observing exploration & mistakes...');
            this.emitLog('▶ Started step-by-step Visual Training...');

            this.visualTrainTimer = setInterval(() => {
                if (this.mode !== 'TRAINING') return;

                const currentState = this.env.getState();
                const decision = this.agent.chooseAction(currentState);
                const stepRes = this.env.step(decision.action);

                const updatedQ = this.agent.learn(
                    currentState,
                    decision.action,
                    stepRes.reward,
                    stepRes.nextState,
                    stepRes.done
                );

                const decisionPayload = {
                    ...decision,
                    qValues: updatedQ
                };

                if (stepRes.reward <= -5 || stepRes.reward >= 15) {
                    this.emitLog(`[Ep ${this.agent.episodes + 1} | ${decision.mode}] ${stepRes.event}`);
                }

                this.emitRender(decisionPayload);
                this.emitStats();

                if (stepRes.done) {
                    this.agent.onEpisodeEnd();
                    this.recordEpisodeToStats(this.env.totalReward, stepRes.win);
                    this.emitLog(
                        `End Ep ${this.agent.episodes}: Reward = ${this.env.totalReward} (${stepRes.win ? 'WIN A+' : 'TIMEOUT'})`
                    );
                    this.env.reset();
                    this.emitRender(decisionPayload);
                    this.emitStats();
                }
            }, 95);
            return;
        }

        // CHẾ ĐỘ 2 & 3: NORMAL (5 Ep/tick) HOẶC TURBO (50 Ep/tick)
        const episodesPerTick = this.trainSpeed === 'normal' ? 5 : 50;
        this.emitStatus(`Training AI Agent (${episodesPerTick} Episodes / tick)...`);
        this.emitLog(`▶ Started Training (${episodesPerTick} Episodes / tick)...`);

        const trainingLoop = () => {
            if (this.mode !== 'TRAINING') return;

            for (let ep = 0; ep < episodesPerTick; ep++) {
                this.runSingleTrainingEpisode();
            }

            this.emitRender(this.lastDecision);
            this.emitStats();
            this.animFrameId = requestAnimationFrame(trainingLoop);
        };

        this.animFrameId = requestAnimationFrame(trainingLoop);
    }

    runSingleTrainingEpisode() {
        this.env.reset();
        let lastDecision = null;

        while (!this.env.done) {
            const currentState = this.env.getState();
            const decision = this.agent.chooseAction(currentState);
            const stepRes = this.env.step(decision.action);

            const updatedQ = this.agent.learn(
                currentState,
                decision.action,
                stepRes.reward,
                stepRes.nextState,
                stepRes.done
            );

            lastDecision = { ...decision, qValues: updatedQ };
        }

        this.agent.onEpisodeEnd();
        this.recordEpisodeToStats(this.env.totalReward, this.env.win);
        this.lastDecision = lastDecision;

        if (this.agent.episodes % 100 === 0) {
            const avg100 = this.statistics.getMovingAverage(100).toFixed(1);
            const sr = this.statistics.getSuccessRate().toFixed(1);
            this.emitLog(
                `[Ep ${this.agent.episodes}] ε=${this.agent.policy.epsilon.toFixed(3)} | Avg100=${avg100} | Win=${sr}%`
            );
        }
    }

    pauseTraining() {
        if (this.mode === 'TRAINING') {
            this.stopAllLoops();
            this.mode = 'PAUSED';
            this.emitStatus(`Training paused at Episode ${this.agent.episodes}.`);
            this.emitLog(`⏸ Paused training at Episode ${this.agent.episodes}.`);
        }
    }

    resumeTraining() {
        if (this.mode === 'PAUSED' || this.mode === 'IDLE') {
            this.startTraining();
        }
    }

    startWatchAI() {
        this.stopAllLoops();
        this.mode = 'WATCHING';
        this.env.reset();
        this.emitStatus('Watching AI Agent (Greedy Exploitation, ε = 0)...');
        this.emitLog(`👁 Watch AI started after ${this.agent.episodes} Episodes.`);
        this.emitRender(null);
        this.emitStats();

        this.watchTimer = setInterval(() => {
            if (this.mode !== 'WATCHING') return;

            const currentState = this.env.getState();
            const decision = this.agent.chooseGreedyAction(currentState);
            const stepRes = this.env.step(decision.action);

            const decisionPayload = {
                ...decision,
                mode: 'Exploit (Greedy)'
            };

            this.emitLog(`Step ${this.env.steps}: ${stepRes.event}`);
            this.emitRender(decisionPayload);
            this.emitStats();

            if (stepRes.done) {
                this.stopAllLoops();
                this.mode = 'IDLE';
                this.emitStatus(stepRes.win ? 'Mission Completed! All 5 teammates rescued.' : 'Episode ended (Timeout).');

                if (stepRes.win && this.callbacks.onVictory) {
                    this.callbacks.onVictory({
                        steps: this.env.steps,
                        totalReward: this.env.totalReward,
                        episodes: this.agent.episodes
                    });
                }
            }
        }, 140);
    }

    enableManualMode() {
        this.stopAllLoops();
        this.mode = 'MANUAL';
        this.env.reset();
        this.emitStatus('Manual Play Mode: Use Arrow Keys or WASD to rescue the team!');
        this.emitLog('🎮 Manual Play enabled (Arrow Keys / WASD).');
        this.emitRender(null);
        this.emitStats();
    }

    bindKeyboard() {
        window.addEventListener('keydown', (e) => {
            if (this.mode !== 'MANUAL' || this.env.done) return;

            const keyMap = {
                ArrowUp: ACTIONS.UP, w: ACTIONS.UP, W: ACTIONS.UP,
                ArrowDown: ACTIONS.DOWN, s: ACTIONS.DOWN, S: ACTIONS.DOWN,
                ArrowLeft: ACTIONS.LEFT, a: ACTIONS.LEFT, A: ACTIONS.LEFT,
                ArrowRight: ACTIONS.RIGHT, d: ACTIONS.RIGHT, D: ACTIONS.RIGHT
            };

            if (!(e.key in keyMap)) return;
            e.preventDefault();

            const stepRes = this.env.step(keyMap[e.key]);
            this.emitLog(`Step ${this.env.steps}: ${stepRes.event}`);
            this.emitRender(null);
            this.emitStats();

            if (stepRes.done) {
                this.mode = 'IDLE';
                this.emitStatus(stepRes.win ? 'You Won! Mission Completed.' : 'Game Over.');
                if (stepRes.win && this.callbacks.onVictory) {
                    this.callbacks.onVictory({
                        steps: this.env.steps,
                        totalReward: this.env.totalReward,
                        episodes: this.agent.episodes
                    });
                }
            }
        });
    }

    saveModel() {
        const payload = {
            ...this.agent.exportModel(),
            rewardHistory: this.statistics.rewardHistory || [],
            winHistory: this.statistics.winHistory || []
        };
        if (StorageManager.saveModel(payload)) {
            this.emitStatus(`Model saved (${this.agent.episodes} Episodes).`);
            this.emitLog(`💾 Saved Q-Table (${this.agent.episodes} Episodes) to LocalStorage.`);
        }
    }

    loadModel() {
        const saved = StorageManager.loadModel();
        if (saved) {
            this.stopAllLoops();
            this.mode = 'IDLE';
            this.agent.importModel(saved);
            this.statistics.rewardHistory = saved.rewardHistory || [];
            this.statistics.winHistory = saved.winHistory || [];
            this.lastFinishedReward = this.statistics.rewardHistory.at(-1) || 0;
            this.env.reset();
            this.emitStatus(`Loaded saved model (${this.agent.episodes} Episodes).`);
            this.emitLog(`📂 Loaded Q-Table (${this.agent.episodes} Episodes) from LocalStorage.`);
            this.emitRender(null);
            this.emitStats();
        } else {
            this.emitStatus('No saved model found in LocalStorage.');
            this.emitLog('⚠ No saved model found.');
        }
    }

    resetAll(keepStorage = false) {
        this.stopAllLoops();
        this.mode = 'IDLE';
        if (!keepStorage) {
            StorageManager.clearModel();
        }
        this.agent.reset();
        this.statistics.rewardHistory = [];
        this.statistics.winHistory = [];
        this.lastFinishedReward = 0;
        this.env.reset();
        this.lastDecision = null;

        this.emitStatus('System reset to Episode 0 (ε = 1.000).');
        this.emitLog('↺ Reset Q-Table & LocalStorage to Episode 0.');
        this.emitRender(null);
        this.emitStats();
    }

    stopAllLoops() {
        if (this.animFrameId) {
            cancelAnimationFrame(this.animFrameId);
            this.animFrameId = null;
        }
        if (this.watchTimer) {
            clearInterval(this.watchTimer);
            this.watchTimer = null;
        }
        if (this.visualTrainTimer) {
            clearInterval(this.visualTrainTimer);
            this.visualTrainTimer = null;
        }
    }

    changeMap(mapIndex) {
        const selectedMap = setActiveMap(mapIndex);
        this.resetAll(false);
        this.emitStatus(`Switched to ${selectedMap.name}. Q-Table reset to Episode 0.`);
        this.emitLog(`🗺️ Switched to ${selectedMap.name} (Q-Table cleared for new layout).`);
    }
}