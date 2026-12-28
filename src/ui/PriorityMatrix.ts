import type { Colonizer, ColonizerPriority, CoreJobRole, JobPriorityMap } from '../state/gameState';

export class PriorityMatrix {
  private readonly root: HTMLElement;
  private readonly state: { colonizers: Colonizer[] };
  private readonly onChange: () => void;
  private readonly roles: CoreJobRole[] = ['Mine', 'Farm', 'Haul', 'Build', 'Craft'];

  constructor(
    root: HTMLElement,
    state: { colonizers: Colonizer[] },
    onChange: () => void
  ) {
    this.root = root;
    this.state = state;
    this.onChange = onChange;
    this.render();
  }

  render(): void {
    this.root.replaceChildren();
    const table = document.createElement('table');
    table.className = 'w-full border-collapse text-[11px] text-slate-200';

    const head = document.createElement('thead');
    head.innerHTML = '<tr><th class="text-left px-1 py-1 font-medium text-slate-400">Colonist</th>'
      + this.roles.map((role) => `<th class="px-1 py-1 text-center font-medium text-slate-400">${role}</th>`).join('')
      + '</tr>'; 
    table.appendChild(head);

    const body = document.createElement('tbody');
    for (const colonist of this.state.colonizers) {
      const row = document.createElement('tr');
      row.className = 'border-t border-slate-800';
      const name = document.createElement('th');
      name.className = 'px-1 py-1 text-left font-medium text-cyan-200';
      name.textContent = colonist.name;
      row.appendChild(name);

      for (const role of this.roles) {
        const cell = document.createElement('td');
        cell.className = 'px-1 py-1 text-center';
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.colonistId = colonist.id;
        button.dataset.role = role;
        button.className = 'priority-cell w-7 h-7 rounded border border-slate-700 bg-slate-900 hover:border-cyan-400 tabular-nums';
        button.addEventListener('click', () => this.cycle(colonist, role, button));
        this.updateButton(button, colonist.jobPriorities[role]);
        cell.appendChild(button);
        row.appendChild(cell);
      }
      body.appendChild(row);
    }
    table.appendChild(body);
    this.root.appendChild(table);
  }

  sync(): void {
    const buttons = this.root.querySelectorAll<HTMLButtonElement>('button.priority-cell');
    const byId = new Map(this.state.colonizers.map((colonist) => [colonist.id, colonist]));
    for (const button of buttons) {
      const colonist = byId.get(button.dataset.colonistId ?? '');
      const role = button.dataset.role as CoreJobRole;
      if (colonist) this.updateButton(button, colonist.jobPriorities[role]);
    }
  }

  private cycle(colonist: Colonizer, role: CoreJobRole, button: HTMLButtonElement): void {
    const current = colonist.jobPriorities[role] ?? 0;
    const next: ColonizerPriority = current === 1 ? 2 : current === 2 ? 3 : current === 3 ? 4 : current === 4 ? 0 : 1;
    colonist.jobPriorities[role] = next;
    this.updateButton(button, next);
    this.onChange();
  }

  private updateButton(button: HTMLButtonElement, value: ColonizerPriority): void {
    button.textContent = value === 0 ? '-' : String(value);
    button.setAttribute('aria-label', value === 0 ? 'Priority off' : `Priority ${value}`);
  }
}
