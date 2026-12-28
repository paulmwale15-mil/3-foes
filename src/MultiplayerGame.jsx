import { useState, useEffect, useRef } from 'react';

import {
  Flame,
  Droplets,
  Mountain,
  Swords,
  Trophy,
  Loader2,
  Check,
  ArrowLeft,
  Zap,
  Volume2,
  VolumeX
} from 'lucide-react';

import { supabase } from './lib/supabase';
import { getPlayerSession } from './lib/auth';

import './MultiplayerGame.css';

const elements = [
  {
    name: 'Fire',
    emoji: '🔥',
    icon: Flame,
    color: '#ff7138',
    description: 'Scorches Rock'
  },
  {
    name: 'Water',
    emoji: '💧',
    icon: Droplets,
    color: '#36a9ff',
    description: 'Extinguishes Fire'
  },
  {
    name: 'Rock',
    emoji: '🪨',
    icon: Mountain,
    color: '#a78bfa',
    description: 'Blocks Water'
  }
];

function ElementalCharacter({ element }) {
  const characters = {
    Fire: {
      src: '/images/fire.webp',
      className: 'fire-art',
      alt: 'Fire elemental'
    },
    Water: {
      src: '/images/water.webp',
      className: 'water-art',
      alt: 'Water elemental'
    },
    Rock: {
      src: '/images/rock.webp',
      className: 'rock-art',
      alt: 'Stone elemental'
    }
  };

  const character = characters[element];

  if (!character) return null;

  return (
    <img
      key={element}
      className={`fighter-art ${character.className}`}
      src={character.src}
      alt={character.alt}
      draggable="false"
    />
  );
}

function MultiplayerGameContent({
  room,
  playerRole,
  onExit
}) {
  // The lobby query does not initially include score fields. Set safe defaults
  // until the full room record is loaded from Supabase.
  const [gameRoom, setGameRoom] = useState(() => ({
    ...room,
    host_score: room.host_score ?? 0,
    guest_score: room.guest_score ?? 0,
    round_number: room.round_number ?? 1
  }));
  const [displayedHostScore, setDisplayedHostScore] = useState(room.host_score ?? 0);
  const [displayedGuestScore, setDisplayedGuestScore] = useState(room.guest_score ?? 0);
  const [displayedRound, setDisplayedRound] = useState(room.round_number ?? 1);

  const [selectedElement, setSelectedElement] = useState(null);
  const [submitted, setSubmitted] = useState(false);

  const [roundResult, setRoundResult] = useState(null);
  const [countdown, setCountdown] = useState(null);
  const [battleRevealed, setBattleRevealed] = useState(false);
  // Locks the final-round state locally as soon as the final clash is revealed.
  const [matchDecided, setMatchDecided] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [dismissedRound, setDismissedRound] = useState(0);

  const [latestBattle, setLatestBattle] = useState(null);
const [soundEnabled, setSoundEnabled] = useState(true);

const soundEnabledRef = useRef(true);
  const audioContextRef = useRef(null);
  const audioCacheRef = useRef({});
  const activeAudioRef = useRef(new Set());
  const audioTimersRef = useRef(new Set());
  const resultTimeoutRef = useRef(null);
  const checkingBattleRef = useRef(false);
  const processedRoundRef = useRef(0);
  const pollingRef = useRef(null);
  const countdownRef = useRef(null);
  const previousRoomStatusRef = useRef(gameRoom.status);

  const stopAllAudio = () => {
    activeAudioRef.current.forEach((audio) => {
      audio.pause();
      audio.currentTime = 0;
    });
    activeAudioRef.current.clear();
  };

  const clearAudioTimers = () => {
    audioTimersRef.current.forEach((timer) => clearTimeout(timer));
    audioTimersRef.current.clear();
  };

  const scheduleAudio = (callback, delay) => {
    const timer = setTimeout(() => {
      audioTimersRef.current.delete(timer);
      if (soundEnabledRef.current) callback();
    }, delay);
    audioTimersRef.current.add(timer);
    return timer;
  };

  const toggleSound = () => {
    const nextEnabled = !soundEnabledRef.current;
    soundEnabledRef.current = nextEnabled;
    setSoundEnabled(nextEnabled);
    if (!nextEnabled) {
      stopAllAudio();
      clearAudioTimers();
    }
  };

  const isHost = playerRole === 'host';

  const myNickname = isHost
    ? gameRoom.host_nickname
    : gameRoom.guest_nickname;

  const opponentNickname = isHost
    ? gameRoom.guest_nickname
    : gameRoom.host_nickname;

  const myScore = isHost
    ? gameRoom.host_score
    : gameRoom.guest_score;

  const opponentScore = isHost
    ? gameRoom.guest_score
    : gameRoom.host_score;

  const round = gameRoom.round_number || 1;
  // SOLO MODE COUNTDOWN SOUND
  const unlockGameAudio = () => {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) return;

    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContextClass();
    }

    if (audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume().catch((error) => {
        console.warn('Audio could not be started:', error);
      });
    }
  };

  const playTone = (
    frequency,
    duration = 0.15,
    type = 'sine',
    volume = 0.08
  ) => {
    if (!soundEnabledRef.current) return;

    try {
      unlockGameAudio();

      const context = audioContextRef.current;
      if (!context) return;

      const oscillator = context.createOscillator();
      const gain = context.createGain();

      oscillator.type = type;
      oscillator.frequency.setValueAtTime(
        frequency,
        context.currentTime
      );

      gain.gain.setValueAtTime(volume, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        context.currentTime + duration
      );

      oscillator.connect(gain);
      gain.connect(context.destination);

      oscillator.start();
      oscillator.stop(context.currentTime + duration);
    } catch (error) {
      console.warn('Audio playback unavailable:', error);
    }
  };

  const playCountdownSound = () => {
    playTone(620, 0.12, 'sine', 0.06);
  };

  const playSoundFile = (filename, volume = 0.8) => {
    if (!soundEnabledRef.current) return;

    const audio = audioCacheRef.current[filename];
    // Never queue a sound that is still loading: a late effect is worse than
    // skipping one effect and keeping the battle timing correct.
    if (!audio || audio.readyState < 2) return;

    audio.pause();
    audio.currentTime = 0;
    audio.volume = volume;
    activeAudioRef.current.add(audio);

    const removeFromActive = () => activeAudioRef.current.delete(audio);
    audio.onended = removeFromActive;
    audio.onerror = removeFromActive;

    audio.play().catch((error) => {
      removeFromActive();
      console.warn(`Could not play ${filename}:`, error);
    });
  };

  // Preload every multiplayer effect as soon as the game screen mounts.
  useEffect(() => {
    const soundFiles = [
      'fire-explosion.wav',
      'water-splash.wav',
      'rock-impact.wav',
      'rock-fall.wav',
      'cinematic-impact.mp3',
      'water-bubbles.wav'
    ];

    soundFiles.forEach((filename) => {
      const audio = new Audio(`/sounds/${filename}`);
      audio.preload = 'auto';
      audio.load();
      audioCacheRef.current[filename] = audio;
    });

    return () => {
      stopAllAudio();
      clearAudioTimers();
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
      }
    };
  }, []);

  const playClashSound = (player, opponent) => {
    if (!soundEnabledRef.current) return;

    if (player === opponent) {
      if (player === 'fire') playSoundFile('fire-explosion.wav', 0.75);
      if (player === 'water') playSoundFile('water-splash.wav', 0.8);
      if (player === 'rock') playSoundFile('rock-impact.wav', 0.8);
      return;
    }

    if ([player, opponent].includes('fire') && [player, opponent].includes('rock')) {
      playSoundFile('fire-explosion.wav', 0.85);
      playSoundFile('rock-fall.wav', 0.65);
      playSoundFile('cinematic-impact.mp3', 0.7);
    } else if ([player, opponent].includes('water') && [player, opponent].includes('fire')) {
      playSoundFile('water-splash.wav', 0.85);
      playSoundFile('water-bubbles.wav', 0.65);
    } else if ([player, opponent].includes('rock') && [player, opponent].includes('water')) {
      playSoundFile('rock-impact.wav', 0.85);
      playSoundFile('water-splash.wav', 0.65);
      playSoundFile('cinematic-impact.mp3', 0.6);
    }
  };

  // A short three-note fanfare, played only when the match winner appears.
  const playVictorySound = () => {
    [659, 784, 1046].forEach((frequency, index) => {
      scheduleAudio(() => playTone(frequency, 0.18, 'sine', 0.075), index * 95);
    });
  };

  const gameOver =
    matchDecided ||
    gameRoom.status === 'finished' ||
    myScore >= 5 ||
    opponentScore >= 5;

  // =========================================
  // LOAD LATEST ROOM
  // =========================================

  const loadRoom = async () => {
  const { data, error } = await supabase
    .from('rooms')
    .select('*')
    .eq('id', room.id)
    .maybeSingle();

  if (error) {
    console.error('Room refresh failed:', error.message);
    return;
  }

  if (!data) {
    console.warn('Room not found or not accessible:', room.id);
    return;
  }

  setGameRoom(data);
  return data;
};

  // =========================================
  // CHECK COMPLETED ROUNDS
  // =========================================

  const checkLatestBattle = async () => {
    // Realtime events and the backup poll can arrive together. Only process
    // one database check at a time so a round cannot start twice.
    if (checkingBattleRef.current) return;
    checkingBattleRef.current = true;

    try {
      const { data, error } = await supabase
        .from('game_rounds')
        .select('*')
        .eq('room_id', room.id)
        .order('round_number', { ascending: false })
        .limit(1);

      if (error) {
        console.error('Battle result check failed:', error);
        return;
      }

      if (!data || data.length === 0) return;

      const battle = data[0];
      if (battle.round_number <= processedRoundRef.current) return;

      processedRoundRef.current = battle.round_number;
      clearAudioTimers();
      stopAllAudio();
      if (resultTimeoutRef.current) clearTimeout(resultTimeoutRef.current);

      setLatestBattle(battle);
      setBattleRevealed(false);

      const updatedRoom = await loadRoom();
      setSelectedElement(null);
      setSubmitted(false);
      setCountdown(3);
      playCountdownSound();

      let count = 3;
      clearInterval(countdownRef.current);

      countdownRef.current = setInterval(() => {
        count--;

        if (count > 0) {
          setCountdown(count);
          if (count === 1) setBattleRevealed(true);
          playCountdownSound();
        } else {
          clearInterval(countdownRef.current);
          countdownRef.current = null;

          setBattleRevealed(true);
          setCountdown('CLASH!');
          playClashSound(battle.host_choice, battle.guest_choice);

          const hostScoreAfterRound = updatedRoom?.host_score ?? gameRoom.host_score;
          const guestScoreAfterRound = updatedRoom?.guest_score ?? gameRoom.guest_score;
          const matchIsDecided = hostScoreAfterRound >= 5 || guestScoreAfterRound >= 5;

          resultTimeoutRef.current = setTimeout(() => {
            resultTimeoutRef.current = null;
            setCountdown(null);
            setRoundResult(battle);

            if (updatedRoom) {
              setDisplayedHostScore(updatedRoom.host_score || 0);
              setDisplayedGuestScore(updatedRoom.guest_score || 0);
              setDisplayedRound(updatedRoom.round_number || 1);
            }

            if (matchIsDecided) {
              setMatchDecided(true);
              requestAnimationFrame(() => {
                requestAnimationFrame(playVictorySound);
              });
            }
          }, 1600);
        }
      }, 1000);
    } finally {
      checkingBattleRef.current = false;
    }
  };

  // =========================================
  // REALTIME + RESULT MONITORING
  // =========================================

  useEffect(() => {
    loadRoom();

    const channel = supabase
      .channel(`multiplayer-game-${room.id}`)

      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'rooms',
          filter: `id=eq.${room.id}`
        },
        (payload) => {
          setGameRoom(payload.new);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'game_rounds',
          filter: `room_id=eq.${room.id}`
        },
        () => {
          checkLatestBattle();
        }
      )
      .subscribe();

    pollingRef.current = setInterval(() => {
  loadRoom();
  checkLatestBattle();
}, 5000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(pollingRef.current);
      clearInterval(countdownRef.current);
      if (resultTimeoutRef.current) clearTimeout(resultTimeoutRef.current);
      clearAudioTimers();
      stopAllAudio();
    };

  }, [room.id]);

  // A rematch starts only after BOTH players request it. The database RPC
  // resets the room atomically; this transition clears each browser's local UI.
  useEffect(() => {
    const previousStatus = previousRoomStatusRef.current;

    if (previousStatus === 'finished' && gameRoom.status === 'playing') {
      processedRoundRef.current = 0;
      setDisplayedHostScore(0);
      setDisplayedGuestScore(0);
      setDisplayedRound(1);
      setSelectedElement(null);
      setSubmitted(false);
      setRoundResult(null);
      setLatestBattle(null);
      setCountdown(null);
      setBattleRevealed(false);
      setMatchDecided(false);
      setError('');
    }

    previousRoomStatusRef.current = gameRoom.status;
  }, [gameRoom.status]);

  // =========================================
  // SELECT ELEMENT
  // =========================================

  const chooseElement = (element) => {
    if (submitted || roundResult || gameOver || loading) {
      return;
    }

    setSelectedElement(element);
    setError('');
  };

  // =========================================
  // SUBMIT MOVE
  // =========================================

  const lockInMove = async () => {
    if (!selectedElement || submitted || loading) return;

    // Browsers require audio to be initialized from a user interaction.
    unlockGameAudio();

    setLoading(true);
    setError('');

    try {
  // Get or create the player's Supabase session.
  // This uses the existing anonymous-auth helper from lib/auth.js.
  const session = await getPlayerSession();

  console.log('MOVE SUBMISSION SESSION:', {
    userId: session?.user?.id,
    hasAccessToken: !!session?.access_token
  });

  if (!session?.access_token || !session?.user?.id) {
    throw new Error(
      'Unable to establish your game session. Please rejoin the room.'
    );
  }

  // Verify the session with Supabase
  const {
    data: { user },
    error: userError
  } = await supabase.auth.getUser();

  if (userError) throw userError;

  if (!user?.id || user.id !== session.user.id) {
    throw new Error('Your player authentication could not be verified.');
  }

  // Submit the move
  const { error: submitError } = await supabase.rpc(
    'submit_game_move',
    {
      input_room: room.id,
      input_choice: selectedElement.toLowerCase()
    }
  );

  if (submitError) throw submitError;

      setSubmitted(true);

      // Attempt to resolve.
      // If the opponent has not submitted yet, the
      // function will reject this attempt. Polling
      // will detect the completed round later.

      const { error: resolveError } = await supabase.rpc(
        'resolve_game_round',
        {
          input_room: room.id
        }
      );

      if (resolveError) {
        console.log(
          'Waiting for opponent to submit their move:',
          resolveError.message
        );
      }

    } catch (err) {
      console.error('Move submission failed:', err);

      setError(
        err.message || 'Unable to submit your move.'
      );

    } finally {
      setLoading(false);
    }
  };

  // =========================================
  // RESULT DISPLAY
  // =========================================

  const getRoundWinnerNickname = () =>
    roundResult?.winner === 'host'
      ? gameRoom.host_nickname
      : gameRoom.guest_nickname;

  const getRoundLoserNickname = () =>
    roundResult?.winner === 'host'
      ? gameRoom.guest_nickname
      : gameRoom.host_nickname;

  const getMyResult = () => {
    if (!roundResult) return null;

    const iWon =
      (isHost && roundResult.winner === 'host') ||
      (!isHost && roundResult.winner === 'guest');

    return iWon ? 'YOU WIN!' : 'YOU LOSE!';
  };

  // Identical elements are a replay, not a win or loss.
  const getDrawCommentary = () => {
    if (!roundResult || roundResult.winner !== 'draw') return '';

    switch (roundResult.host_choice) {
      case 'fire':
        return "Can't fight fire with fire!";
      case 'rock':
        return 'Between a rock and a hard place!';
      case 'water':
        return 'Water down the drain!';
      default:
        return 'Same elements! Play another round.';
    }
  };

  const isDraw = roundResult?.winner === 'draw';

  const getMyChoice = () => {
    if (!roundResult) return null;

    return isHost
      ? roundResult.host_choice
      : roundResult.guest_choice;
  };

  const getOpponentChoice = () => {
    if (!roundResult) return null;

    return isHost
      ? roundResult.guest_choice
      : roundResult.host_choice;
  };

  const nextRound = () => {
    if (!roundResult) return;

    clearAudioTimers();
    stopAllAudio();
    setDismissedRound(roundResult.round_number);

    setRoundResult(null);
    setLatestBattle(null);
    setBattleRevealed(false);

    setSelectedElement(null);
    setSubmitted(false);
    setError('');
  };

  const requestRematch = async () => {
    if (loading || gameRoom.rematch_status === 'pending') return;

    setLoading(true);
    setError('');

    try {
      const { error: rematchError } = await supabase.rpc(
        'request_room_rematch',
        { input_room: room.id }
      );

      if (rematchError) throw rematchError;
      await loadRoom();
    } catch (err) {
      console.error('Rematch request failed:', err);
      setError(err.message || 'Unable to request a rematch.');
    } finally {
      setLoading(false);
    }
  };

  const respondToRematch = async (accept) => {
    if (loading) return;

    setLoading(true);
    setError('');

    try {
      const { error: responseError } = await supabase.rpc(
        'respond_room_rematch',
        {
          input_room: room.id,
          input_accept: accept
        }
      );

      if (responseError) throw responseError;

      // Refresh immediately so both players see the accepted/declined state.
      const refreshedRoom = await loadRoom();
      if (!refreshedRoom) {
        throw new Error('Your response was sent, but the room status could not be refreshed.');
      }

      if (!accept && refreshedRoom.rematch_status !== 'rejected') {
        throw new Error('The decline was not recorded. Please try again.');
      }
    } catch (err) {
      console.error('Rematch response failed:', err);

      // A network response can fail after Supabase has committed the update.
      // Check the room before showing an error, to avoid telling the player
      // that the decline failed when the challenger has already been notified.
      const refreshedRoom = await loadRoom();
      if (!accept && refreshedRoom?.rematch_status === 'rejected') {
        setError('Rematch declined. The challenger has been notified.');
      } else {
        setError(err.message || 'Unable to respond to the rematch request.');
      }
    } finally {
      setLoading(false);
    }
  };

  // =========================================
  // WINNER
  // =========================================

  const matchWinner =
    gameRoom.host_score >= 5
      ? gameRoom.host_nickname
      : gameRoom.guest_score >= 5
        ? gameRoom.guest_nickname
        : null;

  const iAmWinner = matchWinner === myNickname;
  const myPlayerId = isHost ? gameRoom.host_id : gameRoom.guest_id;
  const rematchPending = gameRoom.rematch_status === 'pending';
  const iRequestedRematch = rematchPending && gameRoom.rematch_requested_by === myPlayerId;
  const opponentRequestedRematch = rematchPending && gameRoom.rematch_requested_by !== myPlayerId;
  const matchLoser = matchWinner
    ? (matchWinner === gameRoom.host_nickname
        ? gameRoom.guest_nickname
        : gameRoom.host_nickname)
    : null;

  const getPersonalisedWager = () => {
    if (!gameRoom.wager_text?.trim()) return '';

    return gameRoom.wager_text
      .replace(/\bLoser\b/gi, matchLoser || 'the loser')
      .replace(/\bWinner\b/gi, matchWinner || 'the winner');
  };

  const getRoundWagerCommentary = () => {
    const lines = [
      'The bragging rights are shifting!',
      'That wager is starting to look serious.',
      'Someone is feeling the pressure now.',
      'One step closer to paying up!',
      'Ooh, this rivalry is heating up!',
      'The stakes just got a little higher!'
    ];

    const index = Math.max(0, (roundResult?.round_number || 1) - 1) % lines.length;
    return lines[index];
  };

  const renderReturnToLobby = () => (
    <button
      type="button"
      className="multiplayer-return-lobby-button"
      onClick={onExit}
      style={{
        marginTop: 12,
        padding: '11px 20px',
        background: 'transparent',
        border: '1px solid currentColor',
        borderRadius: 8,
        cursor: 'pointer',
        minHeight: 42
      }}
    >
      RETURN TO LOBBY
    </button>
  );

  const renderRematchActions = () => {
    // A declined request is a final state for this match. The challenger is
    // notified through the shared room row, and neither player can immediately
    // send another request from the same completed match.
    if (gameRoom.rematch_status === 'rejected') {
      return (
        <div className="rematch-request-status" style={{ marginTop: 14 }}>
          <p style={{ margin: '0 0 8px', fontWeight: 700 }}>
            {gameRoom.rematch_requested_by === myPlayerId
              ? `${opponentNickname} declined your rematch request.`
              : 'You declined the rematch request.'}
          </p>
          <p style={{ margin: '0 0 4px' }}>
            This match is complete. You can return to the lobby.
          </p>
          {renderReturnToLobby()}
        </div>
      );
    }

    if (iRequestedRematch) {
      return (
        <div className="rematch-request-status" style={{ marginTop: 14 }}>
          <p style={{ margin: '0 0 6px', fontWeight: 700 }}>REMATCH REQUEST SENT</p>
          <span>Waiting for {opponentNickname} to respond...</span>
          {renderReturnToLobby()}
        </div>
      );
    }

    if (opponentRequestedRematch) {
      return (
        <div className="rematch-response-panel" style={{ marginTop: 14 }}>
          <p style={{ margin: '0 0 12px', fontWeight: 700 }}>
            {opponentNickname} wants a rematch!
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button onClick={() => respondToRematch(true)} disabled={loading}>
              {loading ? 'PLEASE WAIT...' : 'ACCEPT REMATCH'}
            </button>
            <button
              onClick={() => respondToRematch(false)}
              disabled={loading}
              style={{ opacity: loading ? 0.6 : 1 }}
            >
              {loading ? 'PLEASE WAIT...' : 'DECLINE'}
            </button>
          </div>
          {renderReturnToLobby()}
        </div>
      );
    }

    return (
      <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <button onClick={requestRematch} disabled={loading}>
          {loading ? 'PLEASE WAIT...' : 'REMATCH'}
        </button>
        {renderReturnToLobby()}
      </div>
    );
  };

  // =========================================
  // RENDER
  // =========================================

  return (
    <main className="multiplayer-game-shell">

      <header className="multiplayer-game-header">

        <button
          className="game-back-button"
          onClick={onExit}
        >
          <ArrowLeft size={18} />
          EXIT
        </button>

        <div className="multiplayer-game-brand">
          <Swords size={22} />
          3 <strong>FOES</strong>
        </div>

        <div className="multiplayer-header-actions">
          <button
            type="button"
            className="multiplayer-sound-toggle"
            onClick={toggleSound}
            aria-label={soundEnabled ? 'Mute game sounds' : 'Turn game sounds on'}
            aria-pressed={soundEnabled}
            title={soundEnabled ? 'Mute sound' : 'Turn sound on'}
          >
            {soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
            <span>{soundEnabled ? 'SOUND ON' : 'MUTED'}</span>
          </button>

          <span className="online-indicator">ONLINE</span>
        </div>

      </header>

      {/* SCOREBOARD */}

      <section className="multiplayer-scoreboard">

        <div className="multiplayer-score-player">

          <span>PLAYER 1</span>

          <strong>
            {gameRoom.host_nickname}
          </strong>

          <div className="multiplayer-score-number">
            {displayedHostScore}
          </div>

        </div>

        <div className="multiplayer-score-centre">
          <span>ROUND</span>
          <strong>{displayedRound}</strong>
          <small>FIRST TO 5</small>
        </div>

        <div className="multiplayer-score-player">

          <span>PLAYER 2</span>

          <strong>
            {gameRoom.guest_nickname}
          </strong>

          <div className="multiplayer-score-number">
            {displayedGuestScore}
          </div>

        </div>

      </section>

      {/* MATCH FINISHED */}

      {gameOver && matchDecided && countdown === null && !roundResult ? (

        <section className="multiplayer-result-card">

          <Trophy size={52} />

          <span className="multiplayer-eyebrow">
            MATCH COMPLETED
          </span>

          <h1 className={iAmWinner ? 'result-win' : 'result-loss'}>
            {matchWinner?.toUpperCase()} WINS!
          </h1>

          {gameRoom.wager_text?.trim() ? (
            <div className="round-wager-result">
              <strong>THE WAGER</strong>
              <p>Looks like {getPersonalisedWager()}</p>
              <small>{matchWinner} takes the bragging rights. {matchLoser} pays up!</small>
            </div>
          ) : (
            <p>{matchWinner} takes the bragging rights!</p>
          )}

          {renderRematchActions()}

          {error && <p className="multiplayer-error">{error}</p>}

        </section>

      ) : (

        <>

          {/* RESULT */}

          {roundResult ? (

            <section className="multiplayer-result-card">

              <span className="multiplayer-eyebrow">
                {gameOver ? 'MATCH COMPLETED' : `ROUND ${roundResult.round_number} RESULT`}
              </span>

              <h1 className={
                isDraw
                  ? 'result-draw'
                  : gameOver
                    ? (iAmWinner ? 'result-win' : 'result-loss')
                    : (((isHost && roundResult.winner === 'host') ||
                        (!isHost && roundResult.winner === 'guest'))
                        ? 'result-win'
                        : 'result-loss')
              }>
                {isDraw
                  ? 'DRAW!'
                  : gameOver
                    ? `${matchWinner?.toUpperCase()} WINS!`
                    : `${getRoundWinnerNickname()?.toUpperCase()} WINS!`}
              </h1>

              {isDraw ? (
                <p className="round-standard-result draw-commentary">
                  {getDrawCommentary()}
                </p>
              ) : gameOver && gameRoom.wager_text?.trim() ? (
                <div className="round-wager-result">
                  <strong>THE WAGER</strong>
                  <p>Looks like {getPersonalisedWager()}</p>
                  <small>{matchWinner} takes the bragging rights. {matchLoser} pays up!</small>
                </div>
              ) : gameOver ? (
                <p className="round-standard-result">{matchWinner} takes the bragging rights!</p>
              ) : gameRoom.wager_text?.trim() ? (
                <div className="round-wager-result">
                  <strong>THE WAGER IS ON</strong>
                  <p>{getRoundWagerCommentary()}</p>
                </div>
              ) : (
                <p className="round-standard-result">{getMyResult()}</p>
              )}

              <div className="multiplayer-reveal">

                <div>
                  <span>YOU</span>
                  <strong>
                    {getMyChoice()?.toUpperCase()}
                  </strong>
                </div>

                <span className="multiplayer-versus">
                  VS
                </span>

                <div>
                  <span>{opponentNickname}</span>
                  <strong>
                    {getOpponentChoice()?.toUpperCase()}
                  </strong>
                </div>

              </div>

              {gameOver ? renderRematchActions() : (
                <button onClick={nextRound}>
                  {isDraw ? 'PLAY ANOTHER ROUND' : 'NEXT ROUND'}
                </button>
              )}

              {gameOver && error && (
                <p className="multiplayer-error">{error}</p>
              )}

            </section>

          ) : (

            <>

              {/* ARENA */}
<section className={`arena-stage ${countdown !== null ? 'arena-active' : ''} ${countdown === 'CLASH!' ? 'clash ' : ''}${countdown === 'CLASH!' ? `matchup-${[latestBattle?.host_choice, latestBattle?.guest_choice].sort().join('-')} ${latestBattle?.winner === 'draw' ? 'result-draw' : (((isHost && latestBattle?.winner === 'host') || (!isHost && latestBattle?.winner === 'guest')) ? 'result-player' : 'result-opponent')}` : ''}`}>


  <div className="arena-heading">
    <span className="eyebrow">THE BATTLE ARENA</span>
    <h2>3 FOES</h2>
  </div>

  <div className="arena-fighters">

    {/* PLAYER */}
    <div
      className="arena-fighter player-fighter"
      style={{
        '--fighter-color':
          elements.find(e => e.name === (isHost
            ? latestBattle?.host_choice
            : latestBattle?.guest_choice))?.color || '#f5b942'
      }}
    >
      <div className="fighter-energy">
        <div className="fighter-symbol">
          {countdown !== null && !battleRevealed
            ? <Zap size={48} />
            : latestBattle && battleRevealed
              ? <ElementalCharacter element={
                  isHost
                    ? latestBattle.host_choice?.charAt(0).toUpperCase() + latestBattle.host_choice?.slice(1)
                    : latestBattle.guest_choice?.charAt(0).toUpperCase() + latestBattle.guest_choice?.slice(1)
                } />
              : <Zap size={48} />}
        </div>
      </div>

      <span className="fighter-label">{myNickname}</span>
      <span className="fighter-element">
        {latestBattle && battleRevealed
          ? (isHost ? latestBattle.host_choice : latestBattle.guest_choice)?.toUpperCase()
          : submitted ? 'MOVE LOCKED' : 'YOUR MOVE'}
      </span>
    </div>

    {/* CENTRE */}
    <div className="arena-centre">
      <div className="arena-energy-ring">
        <span className="arena-energy-core">
          {countdown !== null
            ? countdown
            : submitted
              ? <Loader2 className="spin" size={30} />
              : 'VS'}
        </span>
      </div>

      <span className="arena-clash-label">
        {countdown === 'CLASH!' ? 'ATTACK!' : 'FIGHT'}
      </span>
    </div>

    {/* OPPONENT */}
    <div
      className="arena-fighter computer-fighter"
      style={{
        '--fighter-color':
          elements.find(e => e.name === (isHost
            ? latestBattle?.guest_choice
            : latestBattle?.host_choice))?.color || '#36a9ff'
      }}
    >
      <div className="fighter-energy">
        <div className="fighter-symbol">
          {countdown !== null && !battleRevealed
            ? <Zap size={48} />
            : latestBattle && battleRevealed
              ? <ElementalCharacter element={
                  isHost
                    ? latestBattle.guest_choice?.charAt(0).toUpperCase() + latestBattle.guest_choice?.slice(1)
                    : latestBattle.host_choice?.charAt(0).toUpperCase() + latestBattle.host_choice?.slice(1)
                } />
              : <Zap size={48} />}
        </div>
      </div>

      <span className="fighter-label">{opponentNickname}</span>
      <span className="fighter-element">
        {latestBattle && battleRevealed
          ? (isHost ? latestBattle.guest_choice : latestBattle.host_choice)?.toUpperCase()
          : submitted ? 'WAITING' : 'READY'}
      </span>
    </div>

  </div>

  {countdown === null && submitted && (
    <div className="opponent-waiting-message">
      <Loader2 className="spin" size={18} />
      WAITING FOR OPPONENT'S MOVE...
    </div>
  )}

  {countdown !== null && (
    <div className="countdown-message">
      {countdown === 'CLASH!' ? '⚡ CLASH!' : countdown}
    </div>
  )}

</section>

              {/* ELEMENT SELECTION */}

              {!submitted && countdown === null && (

                <section className="multiplayer-selection">

                  <div className="multiplayer-selection-heading">
                    <span>YOUR MOVE</span>
                    <h2>Choose Your Element</h2>
                    <p>Your choice remains hidden until both players lock in.</p>
                  </div>

                  <div className="multiplayer-element-grid">

                    {elements.map((element) => {

                      const Icon = element.icon;

                      return (
                        <button
                          key={element.name}
                          className={`multiplayer-element-option ${
                            selectedElement === element.name
                              ? 'selected'
                              : ''
                          }`}
                          style={{
                            '--element-color': element.color
                          }}
                          onClick={() => chooseElement(element.name)}
                        >

                          <Icon size={34} />

                          <strong>{element.name}</strong>

                          <span>{element.description}</span>

                          {selectedElement === element.name && (
                            <Check size={17} />
                          )}

                        </button>
                      );

                    })}

                  </div>

                  <button
                    className="multiplayer-lock-button"
                    onClick={lockInMove}
                    disabled={!selectedElement || loading}
                  >

                    {loading ? (
                      <Loader2 className="spin" size={20} />
                    ) : (
                      <Swords size={20} />
                    )}

                    LOCK IN YOUR MOVE

                  </button>

                </section>

              )}

              {error && (
                <p className="multiplayer-error">
                  {error}
                </p>
              )}

            </>

          )}

        </>

      )}

    </main>
  );
}

// Guard the game screen against an incomplete lobby-to-game handoff.
// Keeping this wrapper separate also ensures the game hooks only run with a valid room.
export default function MultiplayerGame(props) {
  const room = props?.room;

  if (!room?.id) {
    return (
      <main className="multiplayer-game-shell">
        <section className="multiplayer-result-card">
          <h1>ROOM NOT READY</h1>
          <p>We could not load the multiplayer room. Please return to the lobby and join the room again.</p>
          <button onClick={props?.onExit}>RETURN TO LOBBY</button>
        </section>
      </main>
    );
  }

  return <MultiplayerGameContent {...props} room={room} />;
}
