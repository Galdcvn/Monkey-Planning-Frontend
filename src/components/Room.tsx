import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { Socket } from "socket.io-client";
import { Settings } from "lucide-react";
import { CARDS } from "../lib/types";
import type {
  Card,
  LocalUser,
  Player,
  Room,
  Task,
  ThrowEmoji,
  ThrownEmojiEvent,
} from "../lib/types";
import { playMonkeySound } from "../lib/monkeySound";
import { Avatar } from "./Avatar";
import { CreateTask } from "./CreateTask";
import { TaskList } from "./TaskList";
import { RoomSettingsModal } from "./RoomSettingsModal";
import { MonkeyLoader } from "./MonkeyLoader";
import pokerLogo from "../assets/SprintPlanningPokerLogo.png";
import dealerImg from "../assets/dealer.png";
import mesa1 from "../assets/mesa1.png";
import mesa2 from "../assets/mesa2.png";
import mesa3 from "../assets/mesa3.png";
import mesa4 from "../assets/mesa4.png";
import mesa5 from "../assets/mesa5.png";
import mesa6 from "../assets/mesa6.png";
import mesa7 from "../assets/mesa7.png";

const TABLE_IMAGES: Record<string, string> = {
  mesa1,
  mesa2,
  mesa3,
  mesa4,
  mesa5,
  mesa6,
  mesa7,
};

interface RoomProps {
  socket: Socket;
  user: LocalUser;
  roomId: string;
  onLeave: () => void;
}

export function Room({ socket, user, roomId, onLeave }: RoomProps) {
  const [room, setRoom] = useState<Room | null>(null);
  const [error, setError] = useState("");
  const [myVote, setMyVote] = useState<Card | null>(null);
  const [revealCountdown, setRevealCountdown] = useState<number | null>(null);
  const [kicked, setKicked] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [thrownItems, setThrownItems] = useState<ThrownEmojiEvent[]>([]);
  const [hitPlayers, setHitPlayers] = useState<Record<string, number>>({});
  const revealRef = useRef<{ id: string; revealed: boolean } | null>(null);

  const userId = user.userId;

  useEffect(() => {
    const onUpdate = (data: Room) => {
      setRoom(data);
      setError("");
    };
    const onKicked = () => setKicked(true);
    const onThrown = (event: ThrownEmojiEvent) => {
      playMonkeySound(event.emoji);
      setThrownItems((prev) => [...prev, event]);
      window.setTimeout(() => {
        setHitPlayers((prev) => ({
          ...prev,
          [event.targetUserId]: (prev[event.targetUserId] ?? 0) + 1,
        }));
      }, 600);
      window.setTimeout(() => {
        setHitPlayers((prev) => {
          const nextCount = (prev[event.targetUserId] ?? 1) - 1;
          if (nextCount <= 0) {
            const copy = { ...prev };
            delete copy[event.targetUserId];
            return copy;
          }
          return { ...prev, [event.targetUserId]: nextCount };
        });
      }, 1050);
      window.setTimeout(() => {
        setThrownItems((prev) => prev.filter((item) => item.id !== event.id));
      }, 1150);
    };
    socket.on("room:update", onUpdate);
    socket.on("player:kicked", onKicked);
    socket.on("player:thrown", onThrown);
    socket.emit(
      "joinRoom",
      {
        roomId,
        name: user.name,
        icon: user.icon,
        userId,
      },
      () => {},
    );
    return () => {
      socket.off("room:update", onUpdate);
      socket.off("player:kicked", onKicked);
      socket.off("player:thrown", onThrown);
      socket.emit("leaveRoom", { roomId, userId });
    };
  }, [socket, roomId, user.name, user.icon, userId]);

  const activeTask = useMemo(() => {
    if (!room) return null;
    return room.tasks.find((t) => t.id === room.activeTaskId) ?? null;
  }, [room]);

  useEffect(() => {
    setMyVote(null);
  }, [activeTask?.id, activeTask?.revealed]);

  useEffect(() => {
    if (!activeTask) {
      revealRef.current = null;
      setRevealCountdown(null);
      return;
    }
    const prev = revealRef.current;
    revealRef.current = {
      id: activeTask.id,
      revealed: activeTask.revealed,
    };
    if (activeTask.revealed) {
      if (prev && prev.id === activeTask.id && !prev.revealed) {
        setRevealCountdown(3);
      }
    } else {
      setRevealCountdown(null);
    }
  }, [activeTask?.id, activeTask?.revealed]);

  useEffect(() => {
    if (revealCountdown === null || revealCountdown <= 0) return;
    const timer = setTimeout(
      () => setRevealCountdown(revealCountdown - 1),
      1000,
    );
    return () => clearTimeout(timer);
  }, [revealCountdown]);

  if (!room) {
    return (
      <div className="room-loading">
        <MonkeyLoader label="Entrando na sala..." />
        {error && <p className="field-error">{error}</p>}
      </div>
    );
  }

  const players = room.players;

  return (
    <div className={`room theme-${room.color}`}>
      <header className="room-header">
        <div className="room-header-left">
          <h1 className="room-name">{room.name}</h1>
          <p className="room-code">
            Sala <code>{room.id}</code>
          </p>
        </div>
        {activeTask && <p className="room-task-title">{activeTask.title}</p>}
        <div className="room-header-actions">
          <button
            className="room-settings-btn"
            onClick={() => setShowSettings(true)}
            title="Configurações da sala"
            aria-label="Configurações da sala"
          >
            <Settings size={18} />
          </button>
          <button className="btn btn-ghost" onClick={onLeave}>
            Sair
          </button>
        </div>
      </header>

      {error && <p className="field-error room-error">{error}</p>}

      <div className="room-body">
        <aside className="sidebar">
          <CreateTask
            roomId={room.id}
            socket={socket}
            userId={userId}
            disabled={!connectedPlayer(players, userId)}
          />
          <TaskList
            socket={socket}
            roomId={room.id}
            tasks={room.tasks}
            activeTaskId={room.activeTaskId}
            revealingId={
              revealCountdown !== null && revealCountdown > 0
                ? room.activeTaskId
                : null
            }
          />
        </aside>

        <section className="table-area">
          <PokerTable
            room={room}
            activeTask={activeTask}
            userId={userId}
            revealCountdown={revealCountdown}
            thrownItems={thrownItems}
            hitPlayers={hitPlayers}
            onThrowEmoji={(player, emoji) =>
              socket.emit("player:throw", {
                roomId,
                fromUserId: userId,
                targetUserId: player.id,
                emoji,
              })
            }
            onRemovePlayer={(player) =>
              socket.emit("player:remove", {
                roomId,
                userId,
                targetUserId: player.id,
              })
            }
            onReveal={() =>
              activeTask &&
              socket.emit("task:reveal", {
                roomId,
                taskId: activeTask.id,
              })
            }
          />
          <Hand
            activeTask={activeTask}
            myVote={myVote}
            onVote={(card) => onVote(card)}
          />
        </section>
      </div>

      {kicked && (
        <div className="modal-overlay">
          <div className="modal">
            <h2 className="modal-title">Saiu da sala</h2>
            <p className="kicked-text">
              Você foi removido da sala pelo criador.
            </p>
            <button className="btn btn-primary btn-block" onClick={onLeave}>
              Voltar para o início
            </button>
          </div>
        </div>
      )}

      {showSettings && (
        <RoomSettingsModal
          room={room}
          socket={socket}
          userId={userId}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );

  function onVote(card: Card | null) {
    if (!activeTask || !connectedPlayer(players, userId)) return;
    setMyVote(card);
    socket.emit("task:vote", {
      roomId,
      taskId: activeTask.id,
      userId,
      card,
    });
  }
}

function connectedPlayer(players: Player[], userId: string): boolean {
  return players.some((p) => p.id === userId);
}

// O voto é 'hidden' antes da revelação; após revelar, mostra o valor real.
function hasVoted(status: Task["votes"][string] | undefined): boolean {
  return status !== undefined && status !== null;
}

function avatarPosition(
  player: Player,
  room: Room,
  userId: string,
): { left: number; top: number } {
  const isMe = player.id === userId;

  // O próprio usuário fica no centro inferior da mesa.
  if (isMe) {
    return { left: 50, top: 91 };
  }

  // Demais usuários distribuídos no arco superior (topo e laterais).
  const others = room.players.filter((p) => p.id !== userId);
  const index = others.findIndex((p) => p.id === player.id);
  const total = others.length;
  let theta = Math.PI / 2; // topo da mesa
  if (total > 1) {
    theta = Math.PI - (index / (total - 1)) * Math.PI;
  }
  const left = 50 + Math.cos(theta) * 42;
  const top = 50 - Math.sin(theta) * 36;
  return { left, top };
}

function PlayerSeat({
  player,
  isMe,
  userId,
  room,
  activeTask,
  showVotes,
  canRemove,
  isHit,
  onThrowEmoji,
  onRemove,
}: {
  player: Player;
  isMe: boolean;
  userId: string;
  room: Room;
  activeTask: Task | null;
  showVotes: boolean;
  canRemove: boolean;
  isHit: boolean;
  onThrowEmoji: (emoji: ThrowEmoji) => void;
  onRemove: () => void;
}) {
  const pos = avatarPosition(player, room, userId);

  const voted = !!activeTask && hasVoted(activeTask.votes[player.id]);
  const vote = activeTask ? activeTask.votes[player.id] : undefined;
  // Carta revelada: só vira mostrando o valor quando votou.
  const revealed = showVotes && vote !== undefined && vote !== null;

  // Direção do lugar para o centro da mesa (onde a carta fica "na frente").
  const dx = 50 - pos.left;
  const dy = 50 - pos.top;
  const len = Math.hypot(dx, dy) || 1;
  const dist = 85;
  const cardStyle: CSSProperties = {
    transform: `translate(calc(-50% + ${(dx / len) * dist}px), calc(-50% + ${(dy / len) * dist}px))`,
  };

  // Revela as cartas em sequência (efeito cascata).
  const index = room.players.findIndex((p) => p.id === player.id);
  const flipStyle: CSSProperties = {
    transitionDelay: revealed ? `${index * 0.08}s` : "0s",
  };

  return (
    <div
      className={`seat${isHit ? " seat-hit" : ""}`}
      style={{ left: `${pos.left}%`, top: `${pos.top}%` }}
    >
      <div
        className={`seat-card${voted ? " voted" : ""}${revealed ? " revealed" : ""}`}
        style={cardStyle}
      >
        <div className="seat-card-inner" style={flipStyle}>
          <div className="seat-card-face seat-card-back">
            <img className="seat-card-logo" src={pokerLogo} alt="" />
          </div>
          <div className="seat-card-face seat-card-front">{vote}</div>
        </div>
      </div>
      <div className="seat-avatar">
        <Avatar player={player} isMe={isMe} highlight={voted} />
        {player.id === room.createdBy && (
          <img
            className="seat-dealer"
            src={dealerImg}
            alt="Dono da sala"
            title="Dono da sala"
          />
        )}
      </div>
      {!isMe && (
        <div className="seat-throw-actions">
          <button
            type="button"
            className="seat-throw-btn"
            title={`Jogar banana em ${player.name}`}
            aria-label={`Jogar banana em ${player.name}`}
            onClick={() => onThrowEmoji("🍌")}
          >
            🍌
          </button>
          <button
            type="button"
            className="seat-throw-btn"
            title={`Jogar cocô em ${player.name}`}
            aria-label={`Jogar cocô em ${player.name}`}
            onClick={() => onThrowEmoji("💩")}
          >
            💩
          </button>
        </div>
      )}
      {canRemove && (
        <button
          className="seat-remove"
          title={`Remover ${player.name}`}
          aria-label={`Remover ${player.name}`}
          onClick={onRemove}
        >
          ✕
        </button>
      )}
    </div>
  );
}

function PokerTable({
  room,
  activeTask,
  userId,
  revealCountdown,
  thrownItems,
  hitPlayers,
  onThrowEmoji,
  onRemovePlayer,
  onReveal,
}: {
  room: Room;
  activeTask: Task | null;
  userId: string;
  revealCountdown: number | null;
  thrownItems: ThrownEmojiEvent[];
  hitPlayers: Record<string, number>;
  onThrowEmoji: (player: Player, emoji: ThrowEmoji) => void;
  onRemovePlayer: (player: Player) => void;
  onReveal: () => void;
}) {
  const players = room.players;
  const votesGiven = activeTask
    ? players.filter((p) => hasVoted(activeTask.votes[p.id])).length
    : 0;
  const total = players.length;
  const revealed = !!activeTask?.revealed;
  const countdown = revealCountdown;
  const canRemove = room.createdBy === userId;

  // Mostra os valores reais dos votos só depois que a contagem termina.
  const showVotes = revealed && (countdown === null || countdown === 0);

  return (
    <div className="poker-table-wrap">
      {players.map((p) => (
        <PlayerSeat
          key={p.id}
          player={p}
          isMe={p.id === userId}
          userId={userId}
          room={room}
          activeTask={activeTask}
          showVotes={showVotes}
          canRemove={canRemove && p.id !== userId}
          isHit={Boolean(hitPlayers[p.id])}
          onThrowEmoji={(emoji) => onThrowEmoji(p, emoji)}
          onRemove={() => onRemovePlayer(p)}
        />
      ))}

      {thrownItems.map((item) => {
        const fromPlayer = players.find((p) => p.id === item.fromUserId);
        const targetPlayer = players.find((p) => p.id === item.targetUserId);
        if (!targetPlayer) return null;
        const fromPos = fromPlayer
          ? avatarPosition(fromPlayer, room, userId)
          : { left: 50, top: 50 };
        const toPos = avatarPosition(targetPlayer, room, userId);

        return (
          <div
            key={item.id}
            className="thrown-emoji"
            style={
              {
                "--from-x": `${fromPos.left}%`,
                "--from-y": `${fromPos.top}%`,
                "--to-x": `${toPos.left}%`,
                "--to-y": `${toPos.top}%`,
              } as CSSProperties
            }
          >
            <span className="thrown-emoji-glyph">{item.emoji}</span>
          </div>
        );
      })}

      <div
        className={`poker-table table-${room.table}${revealed ? " revealed" : ""}`}
        style={{
          backgroundColor: "transparent",
          backgroundImage: `url(${TABLE_IMAGES[room.table] ?? TABLE_IMAGES.mesa3})`,
        }}
      >
        {activeTask && countdown !== null && countdown > 0 && (
          <div className="table-countdown">{countdown}</div>
        )}

        {activeTask && showVotes && activeTask.result !== null && (
          <div className="table-result-wrap">
            <span className="table-result-label">Média dos pontos</span>
            <span className="table-result-value">{activeTask.result}</span>
            <span className="table-result-points">pontos</span>
          </div>
        )}

        {activeTask && !revealed && (
          <>
            <button className="btn btn-primary" onClick={onReveal}>
              Revelar votos
            </button>
            <div className="table-status">
              Votaram {votesGiven} de {total}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Hand({
  activeTask,
  myVote,
  onVote,
}: {
  activeTask: Task | null;
  myVote: Card | null;
  onVote: (card: Card | null) => void;
}) {
  const revealed = !!activeTask?.revealed;
  const disabled = !activeTask || revealed;

  const handCards: (Card | null)[] = [...CARDS, "🍌"];

  return (
    <div className="hand">
      {handCards.map((value) => {
        const selected = myVote === value;
        return (
          <button
            key={String(value)}
            className={`hand-card${selected ? " selected" : ""}${disabled ? " disabled" : ""}`}
            disabled={disabled}
            onClick={() => (selected ? onVote(null) : onVote(value!))}
          >
            {value}
          </button>
        );
      })}
    </div>
  );
}
