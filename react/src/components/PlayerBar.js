import React from "react";
import "./PlayerBar.css";

// Casino player bar shown below the video: current balance in the centre, with the
// Player (left) and Banker (right) sides labelled. The side the user bet on is
// outlined; the winning side is highlighted. Driven by the dealer bot's
// `baccarat.balance` RTM messages (see RtmChatPanel).
export function PlayerBar({ info }) {
  const currency = info?.currency || "USD";
  const sym = currency === "USD" ? "$" : "";
  const balance = info?.balance != null ? info.balance : 100;
  const betSide = info?.bet_side;
  const winner = info?.winner;
  const delta = info?.delta;

  const sideClass = (side) =>
    `pb-side pb-${side}` +
    (betSide === side ? " pb-bet" : "") +
    (winner === side ? " pb-win" : "");

  return (
    <div className="player-bar">
      <div className={sideClass("player")}>
        <span className="pb-side-label">PLAYER</span>
        {betSide === "player" && <span className="pb-chip">YOUR BET</span>}
      </div>

      <div className="pb-center">
        <span className="pb-balance-label">BALANCE</span>
        <span className="pb-balance">{sym}{balance}</span>
        {delta != null && delta !== 0 && (
          <span className={`pb-delta ${delta > 0 ? "up" : "down"}`}>
            {delta > 0 ? `+${sym}${delta}` : `-${sym}${Math.abs(delta)}`}
          </span>
        )}
        {delta === 0 && winner === "tie" && <span className="pb-delta push">PUSH</span>}
      </div>

      <div className={sideClass("banker")}>
        <span className="pb-side-label">BANKER</span>
        {betSide === "banker" && <span className="pb-chip">YOUR BET</span>}
      </div>
    </div>
  );
}
