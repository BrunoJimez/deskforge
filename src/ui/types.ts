import type { DeskApp } from '../app';

export interface DeskView {
  mount(container: HTMLElement): void;
  update(): void;
  tick?(now: number): void;
  destroy?(): void;
  /** Chamado pelo pânico global (Esc) para limpar estados visuais (teclas presas etc.). */
  panic?(): void;
}

export type ViewFactory = (app: DeskApp) => DeskView;
