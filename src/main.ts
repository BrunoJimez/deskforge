import { DeskApp } from './app';

declare global {
  interface Window {
    deskforgeApp?: DeskApp;
  }
}

const app = new DeskApp();
window.deskforgeApp = app;
app.mount();
