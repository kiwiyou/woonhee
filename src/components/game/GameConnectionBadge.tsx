import type { JSX } from "solid-js";

type ConnectionStatus = "connecting" | "connected" | "disconnected";

interface ConnectionBadgeProps {
  connection: ConnectionStatus;
  onBackToTitle: () => void;
}

interface ConnectionLabelStyle {
  className: string;
  text: string;
}

const CONNECTION_STYLE_MAP: Record<ConnectionStatus, ConnectionLabelStyle> = {
  connected: {
    className: "bg-green-100 text-green-800",
    text: "연결됨",
  },
  connecting: {
    className: "bg-yellow-100 text-yellow-800",
    text: "연결 중",
  },
  disconnected: {
    className: "bg-red-100 text-red-800",
    text: "연결 끊김",
  },
};

export const GameConnectionBadge = (props: ConnectionBadgeProps): JSX.Element => {
  const style = (): ConnectionLabelStyle => CONNECTION_STYLE_MAP[props.connection];

  return (
    <div class="flex items-center gap-2 text-sm">
      <span class={`rounded-full px-3 py-1 font-bold ${style().className}`}>{style().text}</span>
      <button
        class="rounded-lg border border-slate-300 px-3 py-1 hover:border-orange-500"
        onClick={props.onBackToTitle}
        type="button"
      >
        타이틀
      </button>
    </div>
  );
};
