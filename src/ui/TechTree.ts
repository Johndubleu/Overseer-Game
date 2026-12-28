import { TECH_TREE_NODES, type TechNodeDef } from "../data/defs";
import { SFX } from "../audio/sfx";

export class TechTreeUI {
  private container: HTMLElement;
  private nodes: TechNodeDef[] = TECH_TREE_NODES;
  private onUnlock: (id: string) => void;

  constructor(container: HTMLElement, onUnlock: (id: string) => void) {
    this.container = container;
    this.onUnlock = onUnlock;
  }

  render(unlockedTechIds: string[], completedMissions: number[]) {
    this.container.innerHTML = "";
    this.container.classList.add("p-8", "relative", "overflow-x-auto", "w-full", "h-full");

    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.classList.add("absolute", "top-0", "left-0", "w-full", "h-full", "pointer-events-none");
    this.container.appendChild(svg);

    this.nodes.forEach(node => {
      const isUnlocked = unlockedTechIds.includes(node.id);
      const canUnlock = node.prereqs.every(p => unlockedTechIds.includes(p)) && completedMissions.includes(node.missionId);
      const status = isUnlocked ? "unlocked" : (canUnlock ? "available" : "locked");

      this.renderNode(node, status);
      this.renderConnections(node, svg);
    });
  }

  private renderNode(node: TechNodeDef, status: "locked" | "available" | "unlocked") {
    const card = document.createElement("div");
    card.className = `absolute p-4 border rounded-lg transition-colors w-48 ${
      status === "unlocked" ? "bg-emerald-900/50 border-emerald-500 text-emerald-100" 
      : status === "available" ? "bg-cyan-900/50 border-cyan-500 text-white cursor-pointer hover:bg-cyan-800/60" 
      : "bg-slate-900 border-slate-700 text-slate-500"
    }`;
    card.style.left = `${node.col * 240 + 50}px`;
    card.style.top = `${node.row * 120 + 50}px`;
    
    card.innerHTML = `<h3 class="font-bold text-sm">${node.title}</h3><p class="text-[10px] mt-1">${status.toUpperCase()}</p>`;
    
    if (status === "available") {
      card.onclick = () => {
          this.onUnlock(node.id);
          SFX.ding();
      };
    }
    
    this.container.appendChild(card);
  }

  private renderConnections(node: TechNodeDef, svg: SVGElement) {
    node.prereqs.forEach(prereqId => {
      const prereq = this.nodes.find(n => n.id === prereqId);
      if (!prereq) return;

      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", String(prereq.col * 240 + 290));
      line.setAttribute("y1", String(prereq.row * 120 + 100));
      line.setAttribute("x2", String(node.col * 240 + 50));
      line.setAttribute("y2", String(node.row * 120 + 100));
      line.setAttribute("stroke", "#4b5563");
      line.setAttribute("stroke-width", "2");
      svg.appendChild(line);
    });
  }
}
