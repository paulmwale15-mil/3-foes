import { useState, useEffect, useRef } from 'react';

import { supabase } from './lib/supabase';

import {
  Users,
  Swords,
  Copy,
  Share2,
  ArrowLeft,
  Loader2,
  Check,
  Gamepad2,
  ShieldCheck,
  Sparkles,
  RefreshCw,
  Trophy
} from 'lucide-react';

import './MultiplayerLobby.css';

const WAGER_SUGGESTIONS = [
  'Loser does the dishes tonight! 🍽️',
  'Loser takes out the rubbish! 🗑️',
  'Loser performs a silly dance! 💃',
  'Winner chooses the next movie! 🎬',
  'Loser sings a song! 🎤',
  'Loser gives the winner a dramatic compliment! 😂',
  'Loser changes their profile picture for a day! 📸',
  'Loser makes the winner a cup of tea! ☕',
  'Loser tells the worst joke they know! 😆',
  'Winner gets bragging rights for the whole week! 🏆'
];

export default function MultiplayerLobby({ onBack, onStart }) {
  const [nickname, setNickname] = useState(
    localStorage.getItem('elemental_nickname') || ''
  );

  const [roomCode, setRoomCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').trim().toUpperCase().slice(0, 6);
  });
  const [activeRoom, setActiveRoom] = useState(null);
  const [playerRole, setPlayerRole] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  // WAGER
  const [generatedWager, setGeneratedWager] = useState(
    WAGER_SUGGESTIONS[
      Math.floor(Math.random() * WAGER_SUGGESTIONS.length)
    ]
  );

  const [customWager, setCustomWager] = useState('');
  const [useWager, setUseWager] = useState(true);
  const [mobileWagerEditing, setMobileWagerEditing] = useState(false);

  const startedRef = useRef(false);

  const selectedWager = useWager
    ? (customWager.trim() || generatedWager)
    : null;

  // Generate another wager without immediately repeating
  const generateAnotherWager = () => {
    const available = WAGER_SUGGESTIONS.filter(
      (item) => item !== generatedWager
    );

    const next =
      available[Math.floor(Math.random() * available.length)];

    setGeneratedWager(next);
    setCustomWager('');
    setUseWager(true);
  };

  // Validate nickname
  const saveNickname = () => {
    const cleanName = nickname.trim();

    if (!cleanName) {
      setError('Please enter your nickname.');
      return false;
    }

    if (cleanName.length > 16) {
      setError('Your nickname must be 16 characters or less.');
      return false;
    }

    localStorage.setItem('elemental_nickname', cleanName);

    return true;
  };

  // Create a new room
  const createRoom = async () => {
    setError('');

    if (!saveNickname()) return;

    setLoading(true);

    try {
      const { data, error } = await supabase.rpc(
        'create_game_room',
        {
          input_nickname: nickname.trim()
        }
      );

      if (error) throw error;

      const room = Array.isArray(data) ? data[0] : data;

      if (!room?.room_id || !room?.room_code) {
        throw new Error('The room could not be created.');
      }

      // Save the wager in Supabase
      const { error: wagerError } = await supabase.rpc(
        'set_room_wager',
        {
          input_room: room.room_id,
          input_wager: selectedWager
        }
      );

      if (wagerError) throw wagerError;

      setPlayerRole('host');

      setActiveRoom({
        id: room.room_id,
        room_code: room.room_code,
        host_nickname: nickname.trim(),
        guest_nickname: null,
        host_ready: false,
        guest_ready: false,
        wager_text: selectedWager,
        status: 'waiting'
      });

    } catch (err) {
      console.error('Room creation failed:', err);
      setError(err.message || 'Unable to create room.');
    } finally {
      setLoading(false);
    }
  };

  // Join an existing room
  const joinRoom = async () => {
    setError('');

    if (!saveNickname()) return;

    const cleanCode = roomCode.trim().toUpperCase();

    if (cleanCode.length !== 6) {
      setError('Enter a valid six-character room code.');
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await supabase.rpc(
        'join_game_room',
        {
          input_code: cleanCode,
          input_nickname: nickname.trim()
        }
      );

      if (error) throw error;

      const room = Array.isArray(data) ? data[0] : data;

      if (!room?.room_id || !room?.room_code) {
        throw new Error('Unable to join this room.');
      }

      setPlayerRole('guest');

      setActiveRoom({
        id: room.room_id,
        room_code: room.room_code,
        status: 'ready'
      });

    } catch (err) {
      console.error('Room joining failed:', err);
      setError(err.message || 'Unable to join room.');
    } finally {
      setLoading(false);
    }
  };

  // Load room details
  useEffect(() => {
    if (!activeRoom?.id) return;

    let channel;

    const loadRoom = async () => {
  const { data, error } = await supabase
    .from('rooms')
    .select(`
      id,
      room_code,
      host_id,
      guest_id,
      host_nickname,
      guest_nickname,
      host_ready,
      guest_ready,
      wager_text,
      status
    `)
    .eq('id', activeRoom.id)
    .single();

  if (error) {
    console.error('Room refresh failed:', error);
    return;
  }

  setActiveRoom(data);
};
    channel = supabase
      .channel(`room-${activeRoom.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'rooms',
          filter: `id=eq.${activeRoom.id}`
        },
        (payload) => {
          setActiveRoom(payload.new);
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          loadRoom();
        }
      });

    return () => {
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [activeRoom?.id]);

  // Detect when both players are ready and the game starts
  useEffect(() => {
    if (
      activeRoom?.status === 'playing' &&
      onStart &&
      !startedRef.current
    ) {
      startedRef.current = true;
      onStart(activeRoom, playerRole);
    }
  }, [activeRoom, playerRole, onStart]);

  // Player readiness
  const setReady = async () => {
    setError('');
    setLoading(true);

    try {
      const { error } = await supabase.rpc(
        'set_player_ready',
        {
          input_room: activeRoom.id,
          input_ready: true
        }
      );

      if (error) throw error;

      // Refresh room state after readiness update
      const { data, error: loadError } = await supabase
        .from('rooms')
        .select(`
          id,
          room_code,
          host_id,
          guest_id,
          host_nickname,
          guest_nickname,
          host_ready,
          guest_ready,
          wager_text,
          status
        `)
        .eq('id', activeRoom.id)
        .single();

      if (loadError) throw loadError;

      setActiveRoom(data);

    } catch (err) {
      console.error('Readiness update failed:', err);
      setError(err.message || 'Unable to confirm readiness.');
    } finally {
      setLoading(false);
    }
  };

  // Invitation link
  const invitationLink = activeRoom
    ? `${window.location.origin}/?room=${activeRoom.room_code}`
    : '';

  const invitationMessage = () => {
    let message =
      `⚔️ I'm challenging you to a game of 3 FOES!\n\n` +
      `It's like Rock, Paper, Scissors — but cooler.\n\n` +
      `And here's the catch:`;

    if (activeRoom.wager_text?.trim()) {
      message += `\n🎯 ${activeRoom.wager_text.trim()}`;
    } else {
      message += `\n🏆 No wager this time — just bragging rights.`;
    }

    message +=
      `\n\nRoom code: ${activeRoom.room_code}\n` +
      `First to 5 points wins. Think you can beat me?`;

    return message;
  };

  // Copy invitation
  const copyInvitation = async () => {
    try {
      await navigator.clipboard.writeText(
        `${invitationMessage()}\n\n${invitationLink}`
      );

      setCopied(true);

      setTimeout(() => setCopied(false), 2000);

    } catch {
      setError('Unable to copy invitation.');
    }
  };

  // Share through WhatsApp
  const shareWhatsApp = () => {
    const message =
      `${invitationMessage()}\n\n${invitationLink}`;

    window.open(
      `https://wa.me/?text=${encodeURIComponent(message)}`,
      '_blank'
    );
  };

  const opponentJoined =
    Boolean(activeRoom?.guest_id) ||
    activeRoom?.status === 'ready' ||
    activeRoom?.status === 'playing';

  const bothReady =
    activeRoom?.host_ready &&
    activeRoom?.guest_ready;

  const myReady =
    playerRole === 'host'
      ? activeRoom?.host_ready
      : activeRoom?.guest_ready;

  return (
    <main className="multiplayer-shell">

      <header className="multiplayer-header">

        <button className="lobby-back" onClick={onBack}>
          <ArrowLeft size={19} />
          BACK
        </button>

        <div className="lobby-brand">
          <Swords size={25} aria-hidden="true" />
          <div className="lobby-brand-copy">
            <span className="lobby-brand-name">
              <b className="brand-three">3</b><strong>FOES</strong>
            </span>
            <span className="lobby-brand-tagline">MASTER THE ELEMENTS.</span>
          </div>
        </div>

      </header>

      <section className="lobby-content">

        {!activeRoom ? (
          <>
            <div className="lobby-heading">

              <div className="lobby-icon">
                <Users size={32} />
              </div>

              <span className="lobby-eyebrow">
                ONLINE MULTIPLAYER
              </span>

              <h1>CHALLENGE A FRIEND</h1>

              <p>
                Two players. Three elements. One winner.
                <br />
                Who owns the arena?
              </p>

            </div>

            <div className="lobby-card">

              <label htmlFor="nickname">
                YOUR NICKNAME
              </label>

              <input
                id="nickname"
                type="text"
                placeholder="Enter your nickname"
                maxLength={16}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
              />

              {/* FRIENDLY WAGER */}
              <div className="wager-section desktop-wager-section">

                <div className="wager-heading">

                  <div className="wager-heading-icon">
                    <Sparkles size={20} />
                  </div>

                  <div>
                    <span className="wager-eyebrow">
                      MAKE IT INTERESTING!
                    </span>

                    <h3>Add a friendly wager.</h3>
                  </div>

                </div>

                <div className="wager-toggle-row">

                  <span>
                    Include a friendly wager?
                  </span>

                  <button
                    type="button"
                    className={`wager-toggle ${useWager ? 'active' : ''}`}
                    onClick={() => setUseWager(!useWager)}
                    aria-pressed={useWager}
                  >
                    <span />
                  </button>

                </div>

                {useWager && (
                  <>

                    <div className="wager-suggestion">

                      <span className="wager-suggestion-label">
                        <Sparkles size={14} />
                        WAGER IDEA
                      </span>

                      <p>{generatedWager}</p>

                      <button
                        type="button"
                        className="generate-wager-button"
                        onClick={generateAnotherWager}
                      >
                        <RefreshCw size={15} />
                        GENERATE ANOTHER
                      </button>

                    </div>

                    <div className="wager-custom">

                      <label htmlFor="custom-wager">
                        OR WRITE YOUR OWN
                      </label>

                      <input
                        id="custom-wager"
                        type="text"
                        placeholder="Type your own friendly wager..."
                        maxLength={150}
                        value={customWager}
                        onChange={(e) => setCustomWager(e.target.value)}
                      />

                      <span className="wager-character-count">
                        {customWager.length}/150
                      </span>

                    </div>

                  </>
                )}

                {!useWager && (
                  <p className="wager-skipped">
                    No wager. Just a battle for bragging rights!
                  </p>
                )}

              </div>

              {/* Compact wager control for mobile screens */}
              <div className="wager-compact mobile-wager-section">
                <div className="wager-compact-top">
                  <div className="wager-compact-copy">
                    <span className="wager-eyebrow">FRIENDLY WAGER</span>
                    <strong>{useWager ? 'Make it interesting!' : 'No wager selected'}</strong>
                  </div>
                  <button
                    type="button"
                    className={`wager-toggle ${useWager ? 'active' : ''}`}
                    onClick={() => {
                      setUseWager(!useWager);
                      setMobileWagerEditing(false);
                    }}
                    aria-label={useWager ? 'Disable friendly wager' : 'Enable friendly wager'}
                    aria-pressed={useWager}
                  >
                    <span />
                  </button>
                </div>

                {useWager && (
                  <>
                    <p className="wager-compact-preview">
                      {customWager.trim() || generatedWager}
                    </p>
                    <button
                      type="button"
                      className="wager-edit-button"
                      onClick={() => setMobileWagerEditing(!mobileWagerEditing)}
                    >
                      {mobileWagerEditing ? 'DONE' : 'EDIT WAGER'}
                    </button>
                    {mobileWagerEditing && (
                      <div className="wager-edit-panel">
                        <button
                          type="button"
                          className="generate-wager-button"
                          onClick={generateAnotherWager}
                        >
                          <RefreshCw size={13} /> NEW IDEA
                        </button>
                        <input
                          type="text"
                          placeholder="Write your own..."
                          maxLength={150}
                          value={customWager}
                          onChange={(e) => setCustomWager(e.target.value)}
                          aria-label="Custom friendly wager"
                        />
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="lobby-divider">
                <span>CREATE A NEW BATTLE</span>
              </div>

              <button
                className="create-room-button"
                onClick={createRoom}
                disabled={loading}
              >
                {loading ? (
                  <Loader2 className="spin" size={19} />
                ) : (
                  <Swords size={19} />
                )}

                CREATE GAME ROOM
              </button>

              <div className="lobby-divider">
                <span>OR JOIN A FRIEND</span>
              </div>

              <label htmlFor="room-code">
                ROOM CODE
              </label>

              <input
                id="room-code"
                type="text"
                placeholder="e.g. A4F29C"
                maxLength={6}
                value={roomCode}
                onChange={(e) =>
                  setRoomCode(e.target.value.toUpperCase())
                }
              />

              <button
                className="join-room-button"
                onClick={joinRoom}
                disabled={loading}
              >
                {loading ? (
                  <Loader2 className="spin" size={19} />
                ) : (
                  <Users size={18} />
                )}

                JOIN GAME
              </button>

              {error && (
                <p className="lobby-error">{error}</p>
              )}

            </div>
          </>
        ) : (
          <div className="invitation-card">

            <div className="invitation-icon">
              <Gamepad2 size={34} />
            </div>

            <span className="lobby-eyebrow">
              ONLINE BATTLE ROOM
            </span>

            <h1>
              {opponentJoined
                ? 'OPPONENT CONNECTED!'
                : 'YOUR BATTLE AWAITS'}
            </h1>

            <p>
              {opponentJoined
                ? 'Both players are in the arena.'
                : 'Invite a friend. Your battle begins when they join.'}
            </p>

            <div className="room-code-box">
              <span>ROOM CODE</span>

              <strong>
                {activeRoom.room_code}
              </strong>
            </div>

            {/* WAGER DISPLAY */}
            {activeRoom.wager_text && (
              <div className="active-wager-card">

                <span>
                  <Sparkles size={15} />
                  FRIENDLY WAGER
                </span>

                <p>{activeRoom.wager_text}</p>

              </div>
            )}

            <div className="player-connection-card">

              <div className="player-connection-row">

                <div className="player-avatar">
                  <Swords size={20} />
                </div>

                <div className="player-information">
                  <span>PLAYER 1 · HOST</span>

                  <strong>
                    {activeRoom.host_nickname || nickname}
                  </strong>
                </div>

                <ShieldCheck
                  className="connected-icon"
                  size={22}
                />

              </div>

              <div className="player-connection-row">

                <div className="player-avatar opponent-avatar">
                  <Users size={20} />
                </div>

                <div className="player-information">
                  <span>PLAYER 2 · GUEST</span>

                  <strong>
                    {activeRoom.guest_nickname || 'Waiting for player...'}
                  </strong>
                </div>

                {opponentJoined ? (
                  <ShieldCheck
                    className="connected-icon"
                    size={22}
                  />
                ) : (
                  <span className="waiting-dot" />
                )}

              </div>

            </div>

            {!opponentJoined && playerRole === 'host' && (
              <>
                <button
                  className="create-room-button"
                  onClick={copyInvitation}
                >
                  {copied ? (
                    <Check size={19} />
                  ) : (
                    <Copy size={19} />
                  )}

                  {copied ? 'COPIED!' : 'COPY INVITATION'}
                </button>

                <button
                  className="whatsapp-button"
                  onClick={shareWhatsApp}
                >
                  <Share2 size={19} />
                  INVITE THROUGH WHATSAPP
                </button>
              </>
            )}

            {opponentJoined && (
              <div className="readiness-section">

                <div className="readiness-heading">
                  <Trophy size={21} />
                  <h3>READY FOR BATTLE?</h3>
                </div>

                <div className="readiness-status">

                  <div className="readiness-player">
                    <span>YOU</span>

                    <strong>
                      {myReady ? 'READY ✓' : 'NOT READY'}
                    </strong>
                  </div>

                  <div className="readiness-player">
                    <span>OPPONENT</span>

                    <strong>
                      {(playerRole === 'host'
                        ? activeRoom.guest_ready
                        : activeRoom.host_ready)
                        ? 'READY ✓'
                        : 'NOT READY'}
                    </strong>
                  </div>

                </div>

                {!myReady && !bothReady && (
                  <button
                    className="ready-button"
                    onClick={setReady}
                    disabled={loading}
                  >
                    {loading ? (
                      <Loader2 className="spin" size={19} />
                    ) : (
                      <Check size={19} />
                    )}

                    I'M READY!
                  </button>
                )}

                {myReady && !bothReady && (
                  <div className="waiting-message">
                    <span className="waiting-dot" />
                    WAITING FOR YOUR OPPONENT...
                  </div>
                )}

                {bothReady && (
                  <div className="lobby-success">
                    Both players are ready! Starting battle...
                  </div>
                )}

              </div>
            )}

            {!opponentJoined && (
              <div className="waiting-message">
                <span className="waiting-dot" />
                WAITING FOR YOUR OPPONENT...
              </div>
            )}

            {error && (
              <p className="lobby-error">{error}</p>
            )}

          </div>
        )}

      </section>
    </main>
  );
}