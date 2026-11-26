// js/ai/qlearning.js

export class QLearningAgent {
    constructor(options = {}) {
        this.alpha = options.alpha ?? 0.1;
        this.gamma = options.gamma ?? 0.95;
        this.epsilonStart = options.epsilon ?? 1.0;
        this.epsilonMin = options.epsilonMin ?? 0.05;
        this.epsilonDecay = options.epsilonDecay ?? 0.9985;

        this.policy = {
            epsilon: this.epsilonStart
        };

        this.qTable = new Map();
        this.episodes = 0;
        this.numActions = 4;
    }

    encodeState(state) {
        const r1 = state.rescuedHaTrang ? 1 : 0;
        const r2 = state.rescuedUyenNhi ? 1 : 0;
        const r3 = state.rescuedQuynhAnh ? 1 : 0;
        const r4 = state.rescuedHaiAnh ? 1 : 0;
        const r5 = state.rescuedToQuan ? 1 : 0;
        const tr = state.hasTreasure ? 1 : 0;
        return `(${state.x},${state.y}) | Team:[${r1}${r2}${r3}${r4}${r5}] | Tr:${tr}`;
    }

    getQValues(stateKey) {
        if (!this.qTable.has(stateKey)) {
            this.qTable.set(stateKey, [0, 0, 0, 0]);
        }
        return this.qTable.get(stateKey);
    }

    chooseAction(state) {
        const stateKey = this.encodeState(state);
        const qValues = this.getQValues(stateKey);

        let action = 0;
        let mode = 'Exploit';

        if (Math.random() < this.policy.epsilon) {
            action = Math.floor(Math.random() * this.numActions);
            mode = 'Explore';
        } else {
            const maxQ = Math.max(...qValues);
            const bestActions = [];
            for (let a = 0; a < this.numActions; a++) {
                if (qValues[a] === maxQ) bestActions.push(a);
            }
            action = bestActions[Math.floor(Math.random() * bestActions.length)];
        }

        return {
            stateKey,
            qValues: [...qValues],
            action,
            mode
        };
    }

    chooseGreedyAction(state) {
        const stateKey = this.encodeState(state);
        const qValues = this.getQValues(stateKey);
        let bestAction = 0;
        let maxQ = qValues[0];
        for (let a = 1; a < this.numActions; a++) {
            if (qValues[a] > maxQ) {
                maxQ = qValues[a];
                bestAction = a;
            }
        }
        return {
            stateKey,
            qValues: [...qValues],
            action: bestAction,
            mode: 'Exploit'
        };
    }

    learn(state, action, reward, nextState, done) {
        const stateKey = this.encodeState(state);
        const qValues = this.getQValues(stateKey);

        let maxNextQ = 0;
        if (!done) {
            const nextKey = this.encodeState(nextState);
            const nextQValues = this.getQValues(nextKey);
            maxNextQ = Math.max(...nextQValues);
        }

        const tdTarget = reward + this.gamma * maxNextQ;
        const tdError = tdTarget - qValues[action];
        qValues[action] += this.alpha * tdError;

        return [...qValues];
    }

    onEpisodeEnd() {
        this.episodes++;
        this.policy.epsilon = Math.max(
            this.epsilonMin,
            this.policy.epsilon * this.epsilonDecay
        );
    }

    getStateCount() {
        return this.qTable.size;
    }

    exportModel() {
        return {
            episodes: this.episodes,
            epsilon: this.policy.epsilon,
            alpha: this.alpha,
            gamma: this.gamma,
            qTable: Array.from(this.qTable.entries())
        };
    }

    importModel(data) {
        if (!data) return;
        this.episodes = data.episodes ?? 0;
        if (typeof data.epsilon === 'number') {
            this.policy.epsilon = data.epsilon;
        }
        this.qTable = new Map(data.qTable || []);
    }

    reset() {
        this.qTable.clear();
        this.episodes = 0;
        this.policy.epsilon = this.epsilonStart;
    }
}

export default QLearningAgent;