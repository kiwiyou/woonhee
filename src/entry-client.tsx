// @refresh reload
import { StartClient, mount } from "@solidjs/start/client";

const app = document.getElementById("app");
if (!app) {
  throw new Error("앱 마운트 대상(#app)을 찾을 수 없습니다.");
}

mount(() => <StartClient />, app);
