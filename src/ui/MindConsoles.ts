import { ROBOT_UPGRADE_DEFS, type RobotUpgradeKey } from '../data/defs';
import { canAffordCost, spendCost, type GameState } from '../state/gameState';

export class MindConsoles {
  private container: HTMLElement;

  constructor(container: HTMLElement) {
    this.container = container;
  }

  open(state: GameState, onClose: () => void, onUpgrade: () => void): void {
    this.container.classList.remove('hidden');
    this.render(state, onClose, onUpgrade);
  }

  close(): void {
    this.container.classList.add('hidden');
  }

  render(state: GameState, onClose: () => void, onUpgrade: () => void): void {
    this.container.innerHTML = `
      <div class="w-full max-w-2xl rounded-xl border border-cyan-500/40 bg-slate-950/95 p-5 shadow-2xl">
        <div class="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h2 class="text-sm font-semibold text-cyan-200">Chassis Console</h2>
            <p class="mt-1 text-[11px] text-slate-400">Robot chassis upgrades</p>
          </div>
          <button data-mind-close class="rounded border border-slate-700 px-3 py-1 text-xs text-slate-300 hover:bg-slate-800">Close</button>
        </div>
        <div class="grid gap-3 md:grid-cols-2" data-mind-upgrade-list></div>
      </div>`;

    this.container.querySelector('[data-mind-close]')?.addEventListener('click', onClose);
    const list = this.container.querySelector('[data-mind-upgrade-list]');

    for (const upgrade of ROBOT_UPGRADE_DEFS) {
      const current = Math.min(3, Math.max(0, Number(state.robotUpgrades[upgrade.key] ?? 0) || 0));
      const next = upgrade.tiers[current];
      const card = document.createElement('section');
      card.className = 'rounded-lg border border-slate-800 bg-slate-900/70 p-3';

      const costText = next
        ? Object.entries(next.cost).map(([key, value]) => `${value} ${key}`).join(', ')
        : 'Maximum level';
      const affordable = next ? canAffordCost(state, next.cost) : false;

      card.innerHTML = `
        <div class="flex items-start justify-between gap-3">
          <div>
            <h3 class="text-xs font-semibold text-slate-100">${upgrade.label}</h3>
            <p class="mt-1 text-[10px] leading-relaxed text-slate-400">${upgrade.description}</p>
          </div>
          <span class="rounded border border-cyan-500/30 px-2 py-0.5 text-[10px] text-cyan-300">Lv ${current}/3</span>
        </div>
        <div class="mt-3 text-[10px] text-slate-400">${next ? `${next.label} - ${costText}` : costText}</div>`;

      if (next) {
        const button = document.createElement('button');
        button.type = 'button';
        button.disabled = !affordable || (state.mode === 'survival' && !state.completedMissions.includes(10));
        button.className = 'mt-3 w-full rounded border border-cyan-500/50 bg-cyan-950/50 px-2 py-1.5 text-[11px] text-cyan-100 disabled:cursor-not-allowed disabled:border-slate-700 disabled:text-slate-500';
        button.textContent = button.disabled ? 'Requires Mission 10 / Resources' : `Install ${next.label}`;
        button.addEventListener('click', () => {
          if (!canAffordCost(state, next.cost)) return;
          if (!spendCost(state, next.cost)) return;
          state.robotUpgrades[upgrade.key as RobotUpgradeKey] = next.level;
          onUpgrade();
          this.render(state, onClose, onUpgrade);
        });
        card.appendChild(button);
      }

      list?.appendChild(card);
    }
  }
}

