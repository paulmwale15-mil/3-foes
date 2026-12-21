import { useState, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  Flame,
  Droplets,
  Mountain,
  Trophy,
  RotateCcw,
  Zap,
  Swords,
  Users,
  Volume2,
  VolumeX
} from 'lucide-react';

import './App.css';
import { getPlayerSession } from './lib/auth';
import MultiplayerLobby from './MultiplayerLobby';
import MultiplayerGame from './MultiplayerGame';

const elements = [
  {
    name: 'Fire',
    icon: Flame,
    emoji: '🔥',
    color: '#ff7138',
    description: 'Scorches Rock'
  },
  {
    name: 'Water',
    icon: Droplets,
    emoji: '💧',
    color: '#36a9ff',
    description: 'Extinguishes Fire'
  },
  {
    name: 'Rock',
    icon: Mountain,
    emoji: '🪨',
    color: '#a78bfa',
    description: 'Blocks Water'
  }
];

const getElement = (name) =>
  elements.find((element) => element.name === name);

const getWinner = (player, opponent) => {
  if (player === opponent) return 'draw';

  if (
    (player === 'Fire' && opponent === 'Rock') ||
    (player === 'Rock' && opponent === 'Water') ||
    (player === 'Water' && opponent === 'Fire')
  ) {
    return 'player';
  }

  return 'opponent';
};

const getBattleCommentary = (player, opponent) => {
  if (player === opponent) {
    if (player === 'Fire') return "Can't fight fire with fire!";
    if (player === 'Water') return 'SPLASH! Down the drain!';
    return 'Rock and a hard place! Neither gives way.';
  }

  if (
    (player === 'Fire' && opponent === 'Rock') ||
    (opponent === 'Fire' && player === 'Rock')
  ) {
    return 'Fire scorches Rock. The heat wins!';
  }

  if (
    (player === 'Water' && opponent === 'Fire') ||
    (opponent === 'Water' && player === 'Fire')
  ) {
    return 'Water extinguishes Fire. The flames are out!';
  }

  if (
    (player === 'Rock' && opponent === 'Water') ||
    (opponent === 'Rock' && player === 'Water')
  ) {
    return 'Rock blocks Water. The flow is stopped!';
  }

  return '';
};

const getComputerChoice = (difficulty, playerHistory) => {
  const randomChoice = () =>
    elements[Math.floor(Math.random() * elements.length)].name;

  if (difficulty === 'Easy' || playerHistory.length === 0) {
    return randomChoice();
  }

  const counts = {
    Fire: 0,
    Water: 0,
    Rock: 0
  };

  playerHistory.forEach((choice) => {
    counts[choice] = (counts[choice] || 0) + 1;
  });

  const mostUsed = Object.keys(counts).reduce((a, b) =>
    counts[a] >= counts[b] ? a : b
  );

  const counter = {
    Fire: 'Water',
    Water: 'Rock',
    Rock: 'Fire'
  };

  const counterChance = difficulty === 'Hard' ? 0.8 : 0.4;

  if (Math.random() < counterChance) {
    return counter[mostUsed];
  }

  return randomChoice();
};

/* =========================================
   CUSTOM ELEMENTAL CHARACTERS
========================================= */

/* =========================================
   FACELESS ELEMENTAL CHARACTERS
========================================= */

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

function App() {
  const [gameMode, setGameMode] = useState('home');
  const [multiplayerSession, setMultiplayerSession] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState('CONNECTING...');
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const connectPlayer = async () => {
      console.log('CONNECT PLAYER FUNCTION STARTED');

      try {
        const session = await getPlayerSession();

        if (!session?.user?.id || !session?.access_token) {
          throw new Error('No valid player session returned');
        }

        console.log('INITIAL SESSION CHECK:', {
          userId: session.user.id,
          hasAccessToken: !!session.access_token,
          expiresAt: session.expires_at
        });

        if (isMounted) {
          setConnectionStatus('SUPABASE CONNECTED');
          setAuthReady(true);
        }

        console.log('PLAYER ID:', session.user.id);
      } catch (error) {
        console.error('SUPABASE CONNECTION FAILED:', error);

        if (isMounted) {
          setConnectionStatus('CONNECTION FAILED');
          setAuthReady(false);
        }
      }
    };

    connectPlayer();

    return () => {
      isMounted = false;
    };
  }, []);
  const [playerChoice, setPlayerChoice] = useState(null);
  const [computerChoice, setComputerChoice] = useState(null);

  const [playerScore, setPlayerScore] = useState(0);
  const [computerScore, setComputerScore] = useState(0);

  const [round, setRound] = useState(1);
  const [difficulty, setDifficulty] = useState('Medium');

  const [gameState, setGameState] = useState('select');
  const [countdown, setCountdown] = useState(null);

  const [result, setResult] = useState(null);
  const [commentary, setCommentary] = useState('');

  const [history, setHistory] = useState([]);
  const [playerHistory, setPlayerHistory] = useState([]);

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showHistory, setShowHistory] = useState(false);

  const [mobileArena, setMobileArena] = useState(false);

  const countdownRef = useRef(null);
  const revealRef = useRef(null);
  const audioContextRef = useRef(null);

  const gameOver = playerScore >= 5 || computerScore >= 5;

  const winner =
    playerScore >= 5
      ? 'player'
      : computerScore >= 5
        ? 'opponent'
        : null;


  // ================= AUDIO SYSTEM =================

const audioInstancesRef = useRef([]);

const stopAllSounds = () => {
  audioInstancesRef.current.forEach((audio) => {
    audio.pause();
    audio.currentTime = 0;
  });

  audioInstancesRef.current = [];
};

const playSoundFile = (filename, volume = 0.5, delay = 0) => {
  if (!soundEnabled) return;

  const timeout = setTimeout(() => {
    if (!soundEnabled) return;

    const audio = new Audio(`/sounds/${filename}`);

    audio.volume = Math.max(0, Math.min(volume, 1));
    audio.preload = 'auto';

    audioInstancesRef.current.push(audio);

    audio.onended = () => {
      audioInstancesRef.current =
        audioInstancesRef.current.filter((item) => item !== audio);
    };

    audio.play().catch((error) => {
      console.warn(`Sound playback failed: ${filename}`, error);
    });
  }, delay);

  return timeout;
};

// Web Audio engine
const playTone = (
  frequency,
  duration = 0.15,
  type = 'sine',
  volume = 0.045,
  endFrequency = null
) => {
  if (!soundEnabled) return;

  try {
    const AudioContext =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContext) return;

    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContext();
    }

    const context = audioContextRef.current;

    if (context.state === 'suspended') {
      context.resume();
    }

    const oscillator = context.createOscillator();
    const gain = context.createGain();

    const now = context.currentTime;

    oscillator.type = type;

    oscillator.frequency.setValueAtTime(frequency, now);

    if (endFrequency) {
      oscillator.frequency.exponentialRampToValueAtTime(
        endFrequency,
        now + duration
      );
    }

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      now + duration
    );

    oscillator.connect(gain);
    gain.connect(context.destination);

    oscillator.start(now);
    oscillator.stop(now + duration);

  } catch (error) {
    console.warn('Audio playback unavailable:', error);
  }
};

// SPACE BEACON COUNTDOWN
// One clear, brighter chime for each displayed number, with a short echo.
const playBeaconPulse = (count) => {
  if (!soundEnabled) return;

  const frequencies = {
    3: 294,
    2: 349,
    1: 415
  };

  const frequency = frequencies[count];
  if (!frequency) return;

  // Main rounded beacon tone.
  playTone(frequency, 0.48, 'sine', 0.11, frequency * 1.04);

  // A softer, higher harmonic gives the pulse more brightness.
  setTimeout(() => {
    if (soundEnabled) {
      playTone(frequency * 2, 0.30, 'sine', 0.035);
    }
  }, 75);

  // A quiet delayed repeat creates the echoing space-beacon character.
  setTimeout(() => {
    if (soundEnabled) {
      playTone(frequency, 0.36, 'sine', 0.025);
    }
  }, 230);
};

// CLASH CUE
const playClashCue = () => {
  playTone(440, 0.20, 'sawtooth', 0.035, 150);
  playTone(110, 0.22, 'sine', 0.055);
};

// ELEMENTAL CLASH SOUNDS
const playClashSound = (player, opponent) => {
  if (!soundEnabled) return;

  // DRAW
  if (player === opponent) {
    if (player === 'Fire') {
      playSoundFile('fire-explosion.wav', 0.55);
      playSoundFile('fire-crackle.wav', 0.28, 180);
    }

    if (player === 'Water') {
      playSoundFile('water-splash.wav', 0.58);
      playSoundFile('water-bubbles.wav', 0.28, 180);
    }

    if (player === 'Rock') {
      playSoundFile('rock-impact.wav', 0.58);
      playSoundFile('rock-fall.wav', 0.30, 160);
    }

    return;
  }

  // FIRE VS ROCK
  if (
    (player === 'Fire' && opponent === 'Rock') ||
    (player === 'Rock' && opponent === 'Fire')
  ) {
    playSoundFile('fire-explosion.wav', 0.65);
    playSoundFile('rock-fall.wav', 0.42, 150);
  }

  // WATER VS FIRE
  else if (
    (player === 'Water' && opponent === 'Fire') ||
    (player === 'Fire' && opponent === 'Water')
  ) {
    playSoundFile('water-splash.wav', 0.72);
    playSoundFile('water-bubbles.wav', 0.32, 180);
  }

  // ROCK VS WATER
  else if (
    (player === 'Rock' && opponent === 'Water') ||
    (player === 'Water' && opponent === 'Rock')
  ) {
    playSoundFile('rock-impact.wav', 0.68);
    playSoundFile('water-splash.wav', 0.38, 120);
  }
};

// VICTORY
const playVictorySound = () => {
  if (!soundEnabled) return;

  const notes = [523, 659, 784, 1046];

  notes.forEach((frequency, index) => {
    setTimeout(() => {
      playTone(frequency, 0.25, 'sine', 0.055);
    }, index * 145);
  });
};

// DEFEAT
const playDefeatSound = () => {
  if (!soundEnabled) return;

  const notes = [420, 350, 280, 190];

  notes.forEach((frequency, index) => {
    setTimeout(() => {
      playTone(frequency, 0.27, 'triangle', 0.045);
    }, index * 155);
  });
};

// ================= END AUDIO SYSTEM =================

  // =========================================
  // GAME TIMERS
  // =========================================

  const clearTimers = () => {
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
    }

    if (revealRef.current) {
      clearTimeout(revealRef.current);
      revealRef.current = null;
    }
  };

  // =========================================
  // ROUND RESULT
  // =========================================

  const finishRound = (player, opponent) => {
  const roundResult = getWinner(player, opponent);
  const battleCommentary = getBattleCommentary(
    player,
    opponent
  );

  setResult(roundResult);
  setCommentary(battleCommentary);
  setGameState('result');

  const battle = {
    round,
    player,
    opponent,
    result: roundResult,
    commentary: battleCommentary
  };

  setHistory((previous) =>
    [battle, ...previous].slice(0, 10)
  );

  if (roundResult === 'player') {
    setPlayerScore((score) => score + 1);
  } else if (roundResult === 'opponent') {
    setComputerScore((score) => score + 1);
  }

  if (roundResult === 'player' && playerScore + 1 >= 5) {
    setTimeout(playVictorySound, 400);
  }

  if (
    roundResult === 'opponent' &&
    computerScore + 1 >= 5
  ) {
    setTimeout(playDefeatSound, 400);
  }
};

  // =========================================
  // START BATTLE
  // =========================================

  const startBattle = () => {
  if (!playerChoice || gameOver || gameState === 'countdown' || gameState === 'clash') {
    return;
  }

  clearTimers();

  const player = playerChoice;
  const opponent = getComputerChoice(difficulty, playerHistory);

  setComputerChoice(opponent);
  setPlayerHistory((previous) => [...previous, player]);

  setGameState('countdown');
  setMobileArena(true);
  setCountdown(3);

  playBeaconPulse(3);

  let count = 3;

  countdownRef.current = setInterval(() => {
    count -= 1;

        if (count > 0) {
  setCountdown(count);
      playBeaconPulse(count);
} else {
      clearInterval(countdownRef.current);
      countdownRef.current = null;

      // Begin the actual elemental clash
      setGameState('clash');
setCountdown('CLASH!');

playClashCue();

// Start the elemental impact
setTimeout(() => {
  playClashSound(player, opponent);
}, 100);
      // Allow the full cinematic explosion to finish
revealRef.current = setTimeout(() => {
  revealRef.current = null;
  setCountdown(null);
  finishRound(player, opponent);
}, 2000);
    }
  }, 1000);
};

  // =========================================
  // PLAYER ACTIONS
  // =========================================

  const chooseElement = (element) => {
    if (gameOver || gameState === 'countdown') return;

    setPlayerChoice(element);
    setComputerChoice(null);
    setResult(null);
    setCommentary('');
  };

  const nextRound = () => {
    if (gameOver) return;

    setPlayerChoice(null);
    setComputerChoice(null);
    setResult(null);
    setCommentary('');
    setCountdown(null);

    setRound((previous) => previous + 1);
    setGameState('select');
    setMobileArena(false);
  };

  const resetGame = () => {
    clearTimers();

    setPlayerChoice(null);
    setComputerChoice(null);

    setPlayerScore(0);
    setComputerScore(0);

    setRound(1);

    setResult(null);
    setCommentary('');

    setHistory([]);
    setPlayerHistory([]);

    setCountdown(null);
    setGameState('select');
    setMobileArena(false);
    setShowHistory(false);
  };

  const toggleSound = () => {
  setSoundEnabled((previous) => {
    const next = !previous;

    if (!next) {
      stopAllSounds();
    }

    return next;
  });
};
  // =========================================
  // DISPLAY HELPERS
  // =========================================

  const getElementIcon = (name, size = 28) => {
    const element = getElement(name);

    if (!element) return null;

    const Icon = element.icon;

    return <Icon size={size} strokeWidth={2.2} />;
  };

  const getResultText = () => {
    if (result === 'player') return 'YOU WIN!';
    if (result === 'opponent') return 'COMPUTER WINS';
    if (result === 'draw') return 'IT’S A DRAW';

    return '';
  };

  const getResultClass = () => {
    if (result === 'player') return 'win';
    if (result === 'opponent') return 'lose';

    return 'draw';
  };

  // =========================================
  // SCOREBOARD
  // =========================================

  const renderScoreboard = () => (
    <section className="scoreboard dashboard-card">
      <div className="scoreboard-heading">
        <span className="eyebrow">MATCH SCORE</span>
        <span className="round-indicator">
          ROUND {round}
        </span>
      </div>

      <div className="scoreboard-players">
        <div className="score-player">
          <div className="score-avatar player-avatar">
            YOU
          </div>

          <span className="score-name">PLAYER</span>

          <strong className="score-number">
            {playerScore}
          </strong>
        </div>

        <div className="score-divider">:</div>

        <div className="score-player">
          <div className="score-avatar computer-avatar">
            CPU
          </div>

          <span className="score-name">COMPUTER</span>

          <strong className="score-number">
            {computerScore}
          </strong>
        </div>
      </div>

      <div className="score-target">
        FIRST TO 5 WINS
      </div>
    </section>
  );

  // =========================================
  // DIFFICULTY
  // =========================================

  const renderDifficulty = () => (
    <section className="difficulty-selector dashboard-card">
      <div className="difficulty-title">
        <Zap size={16} />
        <span>DIFFICULTY</span>
      </div>

      <div className="difficulty-options">
        {['Easy', 'Medium', 'Hard'].map((level) => (
          <button
            key={level}
            className={`difficulty-option ${
              difficulty === level ? 'active' : ''
            }`}
            onClick={() => {
              if (gameState !== 'countdown') {
                setDifficulty(level);
              }
            }}
            disabled={gameState === 'countdown'}
          >
            {level}
          </button>
        ))}
      </div>

      <p className="difficulty-description">
        {difficulty === 'Easy' &&
          'The computer makes random choices.'}

        {difficulty === 'Medium' &&
          'The computer sometimes counters your habits.'}

        {difficulty === 'Hard' &&
          'The computer frequently counters your habits.'}
      </p>
    </section>
  );

  // =========================================
  // RECENT BATTLES
  // =========================================

  const renderHistory = () => (
    <section className="history-card dashboard-card">
      <div className="history-heading">
        <span className="eyebrow">RECENT BATTLES</span>
        <span className="history-count">
          {history.length}/10
        </span>
      </div>

      {history.length === 0 ? (
        <div className="history-empty">
          Your battles will appear here.
        </div>
      ) : (
        <div className="history-list">
          {history.slice(0, 5).map((battle, index) => (
            <div
              className="history-item"
              key={`${battle.round}-${index}`}
            >
              <span className="history-round">
                R{battle.round}
              </span>

              <span className="history-element">
                {getElement(battle.player)?.emoji}
              </span>

              <span className="history-versus">
                VS
              </span>

              <span className="history-element">
                {getElement(battle.opponent)?.emoji}
              </span>

              <span className={`history-result ${battle.result}`}>
                {battle.result === 'player'
                  ? 'WIN'
                  : battle.result === 'opponent'
                    ? 'LOSS'
                    : 'DRAW'}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );

  // =========================================
  // ELEMENT SELECTION
  // =========================================

  const renderElementSelection = () => (
    <section className="battle-area dashboard-card">
      <div className="battle-area-heading">
        <span className="eyebrow">YOUR MOVE</span>

        <h2>Choose Your Element</h2>

        <p>Pick your fighter for the next clash.</p>
      </div>

      <div className="element-grid">
        {elements.map((element) => {
          const Icon = element.icon;
          const selected = playerChoice === element.name;

          return (
            <button
              key={element.name}
              className={`element-option ${
                selected ? 'selected' : ''
              }`}
              style={{
                '--element-color': element.color
              }}
              onClick={() => chooseElement(element.name)}
              disabled={
                gameOver || gameState === 'countdown'
              }
            >
              <span className="element-visual">
                <Icon size={34} strokeWidth={2} />
              </span>

              <span className="element-name">
                {element.name}
              </span>

              <span className="element-description">
                {element.description}
              </span>

              {selected && (
                <span className="element-selected-label">
                  SELECTED
                </span>
              )}
            </button>
          );
        })}
      </div>

      <button
        className="battle-button"
        onClick={startBattle}
        disabled={
          !playerChoice ||
          gameOver ||
          gameState === 'countdown'
        }
      >
        <Swords size={19} />

        <span>LET'S CLASH</span>

        <Zap size={17} />
      </button>

      <p className="battle-hint">
        Choose wisely. First to 5 points wins.
      </p>
    </section>
  );

    // =========================================
  // BATTLE ARENA
  // =========================================

  const renderArena = () => {
    const battleWinner =
      playerChoice && computerChoice
        ? getWinner(playerChoice, computerChoice)
        : null;

    const winningElement =
      battleWinner === 'player'
        ? playerChoice
        : battleWinner === 'opponent'
          ? computerChoice
          : null;

    return (
      <section
        className={`arena-stage dashboard-card ${
          gameState === 'countdown' ? 'arena-active' : ''
        } ${
          gameState === 'clash' ? 'clash-active' : ''
        } ${
          gameState === 'result' ? `result-${result}` : ''
        } ${
          battleWinner === 'player' ? 'winner-player' : ''
        } ${
          battleWinner === 'opponent' ? 'winner-opponent' : ''
        } ${
          winningElement
            ? `attack-${winningElement.toLowerCase()}`
            : ''
        } ${
          playerChoice && computerChoice
            ? `matchup-${[playerChoice, computerChoice]
                .sort()
                .map((element) => element.toLowerCase())
                .join('-')}`
            : ''
        }`}
      >

        <div className="arena-heading">
          <span className="eyebrow">
            THE BATTLE ARENA
          </span>

          <h2>3 FOES</h2>
        </div>

        <div className="arena-fighters">

          {/* PLAYER */}
          <div
            className="arena-fighter player-fighter"
            style={{
              '--fighter-color':
                getElement(playerChoice)?.color || '#ffb547'
            }}
          >
            <div className="fighter-energy">
              <div className="fighter-symbol">
                {gameState === 'countdown' || !playerChoice
                  ? <Zap size={48} strokeWidth={2.5} />
                  : <ElementalCharacter element={playerChoice} />}
              </div>
            </div>

            <span className="fighter-label">
              YOU
            </span>

            <span className="fighter-element">
              {gameState === 'countdown'
                ? 'READY'
                : playerChoice || 'SELECT'}
            </span>
          </div>

          {/* CENTRE */}
          <div className="arena-centre">
            <div className="arena-energy-ring">
              <div className="arena-energy-core">
                {countdown !== null
                  ? countdown
                  : gameState === 'result'
                    ? result === 'draw'
                      ? '='
                      : '!'
                    : 'VS'}
              </div>
            </div>

            <span className="arena-clash-label">
              {gameState === 'countdown'
                ? 'GET READY'
                : gameState === 'clash'
                  ? 'ATTACK!'
                  : gameState === 'result'
                    ? 'CLASH'
                    : 'FIGHT'}
            </span>
          </div>

          {/* COMPUTER */}
          <div
            className="arena-fighter computer-fighter"
            style={{
              '--fighter-color':
                getElement(computerChoice)?.color || '#a78bfa'
            }}
          >
            <div className="fighter-energy">
              <div className="fighter-symbol">
                {gameState === 'countdown' || !computerChoice
                  ? <Zap size={48} strokeWidth={2.5} />
                  : <ElementalCharacter element={computerChoice} />}
              </div>
            </div>

            <span className="fighter-label">
              COMPUTER
            </span>

            <span className="fighter-element">
              {gameState === 'countdown'
                ? 'READY'
                : computerChoice || 'WAITING'}
            </span>
          </div>

          {/* ELEMENTAL ATTACK EFFECTS */}
          {gameState === 'clash' && (
            <div className="battle-effects" aria-hidden="true">

              <div className="battle-projectile" />
              <div className="battle-impact" />

              {/* FIRE DEFEATS ROCK */}
              {winningElement === 'Fire' && (
  <div className="rock-blast" aria-hidden="true">

    {/* Initial impact flash */}
    <div className="rock-blast-flash" />

    {/* Expanding explosion ring */}
    <div className="rock-blast-ring" />

    {/* Central explosion glow */}
    <div className="rock-blast-core" />

    {/* Large and small rock fragments */}
    <div className="rock-shards">
      {Array.from({ length: 18 }, (_, index) => (
        <span
          key={`rock-shard-${index + 1}`}
          className={`rock-shard rock-shard-${index + 1}`}
        />
      ))}
    </div>

    {/* Dust cloud */}
    <div className="rock-dust-cloud">
      {Array.from({ length: 12 }, (_, index) => (
        <span
          key={`rock-dust-${index + 1}`}
          className={`rock-dust-particle rock-dust-${index + 1}`}
        />
      ))}
    </div>

    {/* Flying embers */}
    <div className="rock-blast-embers">
      {Array.from({ length: 8 }, (_, index) => (
        <span
          key={`rock-ember-${index + 1}`}
          className={`rock-blast-ember ember-${index + 1}`}
        />
      ))}
    </div>

  </div>
)}

              {/* WATER DEFEATS FIRE */}
              {winningElement === 'Water' && (
                <div className="impact-effect fire-extinguish">
                  <span className="water-splash splash-core" />

                  <span className="water-droplet droplet-1" />
                  <span className="water-droplet droplet-2" />
                  <span className="water-droplet droplet-3" />
                  <span className="water-droplet droplet-4" />
                  <span className="water-droplet droplet-5" />

                  <span className="steam-cloud steam-1" />
                  <span className="steam-cloud steam-2" />
                  <span className="steam-cloud steam-3" />
                </div>
              )}

              {/* ROCK DEFEATS WATER */}
              {winningElement === 'Rock' && (
                <div className="impact-effect water-destruction">
                  <span className="water-splash splash-core" />

                  <span className="water-droplet droplet-1" />
                  <span className="water-droplet droplet-2" />
                  <span className="water-droplet droplet-3" />
                  <span className="water-droplet droplet-4" />
                  <span className="water-droplet droplet-5" />
                  <span className="water-droplet droplet-6" />

                  <span className="impact-ring" />
                </div>
              )}

              {/* DRAW */}
              {battleWinner === 'draw' && (
                <div className="impact-effect draw-burst">
                  <span className="draw-energy energy-1" />
                  <span className="draw-energy energy-2" />
                  <span className="draw-energy energy-3" />
                  <span className="draw-energy energy-4" />
                </div>
              )}

            </div>
          )}

        </div>

        {/* ROUND RESULT */}
        {gameState === 'result' && result && (
          <div className={`result-panel ${getResultClass()}`}>
            <div className="result-heading">
              {getResultText()}
            </div>

            <p className="result-commentary">
              {commentary}
            </p>

            {!gameOver && (
              <button
                className="mobile-next-button"
                onClick={nextRound}
              >
                CHOOSE NEXT MOVE
              </button>
            )}
          </div>
        )}

        {/* GAME OVER */}
        {gameOver && (
          <div className={`game-over ${winner}`}>
            <Trophy size={30} />

            <h2>
              {winner === 'player'
                ? 'VICTORY!'
                : 'BETTER LUCK NEXT TIME'}
            </h2>

            <p>
              {winner === 'player'
                ? 'You have conquered the arena.'
                : 'The computer takes this match.'}
            </p>

            <button onClick={resetGame}>
              <RotateCcw size={17} />
              PLAY AGAIN
            </button>
          </div>
        )}

      </section>
    );
  };

  // =========================================
  // MAIN PAGE
  // =========================================

  // ONLINE MULTIPLAYER BATTLE
console.log('MULTIPLAYER SESSION:', multiplayerSession);
  if (gameMode === 'multiplayer-game' && multiplayerSession) {
  return (
    <MultiplayerGame
      room={multiplayerSession.room}
      playerRole={multiplayerSession.playerRole}
      onExit={() => {
        setMultiplayerSession(null);
        setGameMode('home');
      }}
    />
  );
}

// ONLINE MULTIPLAYER LOBBY
if (gameMode === 'multiplayer') {
  // Do not mount the lobby until the anonymous Supabase session is ready.
  if (!authReady) {
    return (
      <main className="game-shell">
        <section
          className="dashboard-card"
          style={{
            maxWidth: '520px',
            margin: '80px auto',
            padding: '32px',
            textAlign: 'center'
          }}
        >
          <h2>
            {connectionStatus === 'CONNECTION FAILED'
              ? 'CONNECTION FAILED'
              : 'CONNECTING TO ARENA...'}
          </h2>

          <p>
            {connectionStatus === 'CONNECTION FAILED'
              ? 'Unable to establish your player session. Please check your internet connection and refresh the page.'
              : 'Preparing your player session. Please wait.'}
          </p>

          <button
            className="battle-button"
            onClick={() => setGameMode('home')}
          >
            BACK
          </button>
        </section>
      </main>
    );
  }

  return (
    <MultiplayerLobby
      onBack={() => setGameMode('home')}
      onStart={(room, playerRole) => {
        setMultiplayerSession({
          room,
          playerRole
        });

        setGameMode('multiplayer-game');
      }}
    />
  );
}

  // GAME MODE SELECTION
  if (gameMode === 'home') {
    return (
      <main className="game-shell mode-home-shell">

        <header className="game-header">

  <button
    className="lobby-back"
    onClick={() => setGameMode('home')}
  >
    <ArrowLeft size={16} />
    BACK
  </button>

  <div className="brand">
            <div className="brand-mark">
              <Swords size={24} />
            </div>

            <div className="brand-copy">
              <h1 className="three-foes-wordmark">
                <b className="brand-three">3</b><span>FOES</span>
              </h1>

              <p>
                MASTER THE ELEMENTS.
              </p>
            </div>
          </div>
        </header>

        <section className="mode-selection">

          <div className="mode-heading">
            <span className="eyebrow">
              ENTER THE ARENA
            </span>

            <h2>HOW DO YOU WANT TO PLAY?</h2>

            <p>
              Challenge a friend or test your skills
              against the computer.
            </p>
          </div>

          <div className="mode-cards">

            <button
              className="mode-card multiplayer-mode"
              onClick={() => setGameMode('multiplayer')}
            >
              <div className="mode-icon">
                <Users size={36} />
              </div>

              <span className="mode-tag">
                PLAY ONLINE
              </span>

              <h3>CHALLENGE A FRIEND</h3>

              <p>
                Invite a friend and battle online.
                Only one of you can rule the arena.
              </p>

              <span className="mode-action">
                CREATE OR JOIN GAME →
              </span>
            </button>

            <button
              className="mode-card solo-mode"
              onClick={() => setGameMode('solo')}
            >
              <div className="mode-icon">
                <Swords size={36} />
              </div>

              <span className="mode-tag">
                PLAY SOLO
              </span>

              <h3>SOLO BATTLE</h3>

              <p>
                Take on the computer.
                Choose your element and fight for victory.
              </p>

              <span className="mode-action">
                ENTER THE ARENA →
              </span>
            </button>

          </div>

              </section>

      <footer className="mode-footer">
        <span>🔥 FIRE BEATS ROCK</span>
        <span>🪨 ROCK BEATS WATER</span>
        <span>💧 WATER BEATS FIRE</span>
      </footer>

    </main>
    );
  }

  // EXISTING SOLO GAME
  return (
    <main className="game-shell">
        <header className="game-header">

  <button
    className="lobby-back"
    onClick={() => setGameMode('home')}
  >
    <ArrowLeft size={16} />
    BACK
  </button>

  <div className="brand">
          <div className="brand-mark">
            <Swords size={24} />
          </div>

          <div className="brand-copy">
            <h1 className="three-foes-wordmark">
              <b className="brand-three">3</b><span>FOES</span>
            </h1>

            <p>
              MASTER THE ELEMENTS.
            </p>
          </div>
        </div>

        <div className="header-actions">
          <div
  className="match-status"
  style={{
    color:
      connectionStatus === 'SUPABASE CONNECTED'
        ? '#42d392'
        : connectionStatus === 'CONNECTION FAILED'
          ? '#f07171'
          : '#f5b942',
    borderColor:
      connectionStatus === 'SUPABASE CONNECTED'
        ? '#42d392'
        : connectionStatus === 'CONNECTION FAILED'
          ? '#f07171'
          : '#f5b942'
  }}
>
  <span className="status-dot" />
  <span>{connectionStatus}</span>
</div>

          <button
            className="sound-toggle"
            onClick={toggleSound}
            aria-label={
              soundEnabled ? 'Mute sound' : 'Enable sound'
            }
            title={
              soundEnabled ? 'Mute sound' : 'Enable sound'
            }
          >
            {soundEnabled ? (
              <Volume2 size={19} />
            ) : (
              <VolumeX size={19} />
            )}
          </button>

          <button
            className="reset-button"
            onClick={resetGame}
            title="Reset game"
          >
            <RotateCcw size={17} />
            <span>RESET</span>
          </button>
        </div>
      </header>

      <div
        className={`game-dashboard ${
          mobileArena ? 'arena-active' : ''
        }`}
      >
        <aside className="dashboard-side dashboard-left">
          {renderScoreboard()}
          {renderDifficulty()}

          <div className="desktop-history">
            {renderHistory()}
          </div>
        </aside>

        <section className="dashboard-centre">
          <div className="mobile-select-view">
            {renderElementSelection()}
          </div>

          <div className="mobile-arena-view">
            {renderArena()}
          </div>
        </section>

        <aside className="dashboard-side dashboard-right">
          {renderElementSelection()}
        </aside>
      </div>

      <div className="mobile-history">
        <button
          className="mobile-history-toggle"
          onClick={() =>
            setShowHistory((previous) => !previous)
          }
        >
          <span>
            RECENT BATTLES ({history.length})
          </span>

          <span>{showHistory ? '−' : '+'}</span>
        </button>

        {showHistory && renderHistory()}
      </div>

      <footer className="game-footer">
        <span>🔥 FIRE BEATS ROCK</span>
        <span>🪨 ROCK BEATS WATER</span>
        <span>💧 WATER BEATS FIRE</span>
      </footer>
    </main>
  );
}

export default App;