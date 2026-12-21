// Teks antarmuka hub + Ludo. Bahasa disimpan per perangkat (localStorage).
export const LANGS = [
  { id: 'en', name: 'English', sub: 'Default' },
  { id: 'id', name: 'Bahasa Indonesia', sub: 'Indonesian' },
  { id: 'es', name: 'Español', sub: 'Spanish' },
  { id: 'pt', name: 'Português', sub: 'Portuguese' },
  { id: 'fr', name: 'Français', sub: 'French' }
];

const EN = {
  uPass: 'PASS', uDrawHint: 'Tap the deck to draw', uPlayHint: 'Play a card', uChoose: 'Choose a color', uDrawn: 'Play it or pass', uCards: '{n} cards', uOne: 'UNO!', uSkip: '{n} was skipped', uRev: 'Direction reversed', uD2: '{n} draws 2', uD4: '{n} draws 4', uDraw: '{n} drew a card', uWild: '{n} chose {c}', uDeck: 'Deck', r_uno_1: 'Match the top card by color or number', r_uno_2: 'Skip, Reverse, +2 and Wild cards change the game', r_uno_3: 'First player to play all cards wins', games: 'Games', gamesDesc: 'Ludo, Snakes & Ladders and more', soon: 'soon', g_ludo: 'Ludo', g_snakes: 'Snakes & Ladders', g_uno: 'Uno', g_chess: 'Chess', g_poker: 'Poker', r_snakes_1: 'Roll the dice and move that many squares', r_snakes_2: 'Ladders take you up, snakes slide you down', r_snakes_3: 'You need the exact number to land on 100 · a 6 rolls again', sLadder: '{n} climbed a ladder!', sSnake: '{n} was bitten by a snake!', needTwo: 'Need at least {n} players', choose: 'Choose what to do together', musicDesc: 'Play songs together, queue and live lyrics', ludoDesc: 'Classic Ludo with friends, 2 to 4 players', active: 'ACTIVE', listening: '{n} listening', ludoStats: '{r} open rooms · {p} playing', idle: 'Nothing playing', music: 'Music', musicSub: 'Listen together in voice', ludo: 'Ludo', ludoSub: 'Play with friends',
  back: 'Back', language: 'Language', done: 'DONE', create: '+ CREATE ROOM', openRooms: 'OPEN ROOMS',
  roomsCount: '{r} rooms · {p} players', noRooms: 'No rooms yet. Create one!', join: 'JOIN', full: 'FULL', watch: 'WATCH', playingNow: 'IN GAME',
  waitingRoom: 'WAITING ROOM', playersCount: '{n}/{m} players', empty: 'Empty', invite: 'INVITE FRIENDS', waiting: 'WAITING', ready: 'READY', you: 'You',
  rules: 'RULES', rule1: 'Roll a 6 to leave home and roll again', rule2: 'Landing on an opponent captures it (star squares are safe)', rule3: 'You need the exact roll to reach the center',
  leave: 'LEAVE', start: 'START GAME', hostStarts: 'Waiting for the host to start…', watching: 'You are watching',
  yourTurn: 'YOUR TURN', tap: 'TAP', turnOf: "{n}'s turn", rolled: 'Rolled {n}', tapToken: 'Tap a glowing token', tapDice: 'Tap the dice to roll',
  atHome: '{n} at home', finished: '{n} finished', left: 'Left', wins: '{n} wins!', youWin: 'You win!', playAgain: 'PLAY AGAIN', toLobby: 'LOBBY',
  moved: '{n} moved', captured: '{n} was sent home', sixes: 'Three 6s in a row — turn lost', nomove: 'No move possible', loading: 'Loading…',
  changeColor: 'Tap an empty seat to switch color', roomGone: 'That room is gone.', host: 'Host', turnN: 'Turn {n}', menu: 'Menu', cc: { r: 'Red', g: 'Green', y: 'Yellow', b: 'Blue', p: 'Purple', o: 'Orange' }
};
const ID = {
  uPass: 'LEWATI', uDrawHint: 'Ketuk tumpukan untuk ambil kartu', uPlayHint: 'Mainkan satu kartu', uChoose: 'Pilih warna', uDrawn: 'Mainkan atau lewati', uCards: '{n} kartu', uOne: 'UNO!', uSkip: '{n} dilewati', uRev: 'Arah dibalik', uD2: '{n} ambil 2', uD4: '{n} ambil 4', uDraw: '{n} ambil kartu', uWild: '{n} memilih {c}', uDeck: 'Tumpukan', r_uno_1: 'Cocokkan kartu teratas dengan warna atau angka', r_uno_2: 'Kartu Skip, Reverse, +2 dan Wild mengubah permainan', r_uno_3: 'Yang pertama menghabiskan kartu menang', games: 'Game', gamesDesc: 'Ludo, Ular Tangga dan lainnya', soon: 'segera', g_ludo: 'Ludo', g_snakes: 'Ular Tangga', g_uno: 'Uno', g_chess: 'Catur', g_poker: 'Poker', r_snakes_1: 'Lempar dadu dan jalan sejumlah petak', r_snakes_2: 'Tangga membawamu naik, ular membuatmu turun', r_snakes_3: 'Harus pas di angka 100 · angka 6 lempar lagi', sLadder: '{n} naik tangga!', sSnake: '{n} digigit ular!', needTwo: 'Minimal {n} pemain', choose: 'Pilih mau ngapain bareng', musicDesc: 'Putar lagu bareng, antrean, dan lirik langsung', ludoDesc: 'Ludo klasik bareng teman, 2 sampai 4 pemain', active: 'AKTIF', listening: '{n} mendengarkan', ludoStats: '{r} room terbuka · {p} bermain', idle: 'Tidak ada lagu', music: 'Musik', musicSub: 'Dengarkan bareng di voice', ludo: 'Ludo', ludoSub: 'Main bareng teman',
  back: 'Kembali', language: 'Bahasa', done: 'SELESAI', create: '+ BUAT ROOM', openRooms: 'ROOM TERBUKA',
  roomsCount: '{r} room · {p} pemain', noRooms: 'Belum ada room. Buat satu!', join: 'GABUNG', full: 'PENUH', watch: 'TONTON', playingNow: 'MAIN',
  waitingRoom: 'RUANG TUNGGU', playersCount: '{n}/{m} pemain', empty: 'Kosong', invite: 'AJAK TEMAN', waiting: 'MENUNGGU', ready: 'SIAP', you: 'Kamu',
  rules: 'ATURAN', rule1: 'Lempar angka 6 untuk keluar dari kandang dan lempar lagi', rule2: 'Mendarat di lawan akan memakannya (kotak bintang aman)', rule3: 'Butuh angka pas untuk sampai ke tengah',
  leave: 'KELUAR', start: 'MULAI MAIN', hostStarts: 'Menunggu host memulai…', watching: 'Kamu menonton',
  yourTurn: 'GILIRANMU', tap: 'KETUK', turnOf: 'Giliran {n}', rolled: 'Dapat {n}', tapToken: 'Ketuk bidak yang menyala', tapDice: 'Ketuk dadu untuk melempar',
  atHome: '{n} di kandang', finished: '{n} selesai', left: 'Keluar', wins: '{n} menang!', youWin: 'Kamu menang!', playAgain: 'MAIN LAGI', toLobby: 'LOBI',
  moved: '{n} jalan', captured: '{n} dikirim pulang', sixes: 'Tiga angka 6 berturut-turut — giliran hangus', nomove: 'Tidak ada langkah', loading: 'Memuat…',
  changeColor: 'Ketuk kursi kosong untuk ganti warna', roomGone: 'Room sudah tidak ada.', host: 'Host', turnN: 'Giliran {n}', menu: 'Menu', cc: { r: 'Merah', g: 'Hijau', y: 'Kuning', b: 'Biru', p: 'Ungu', o: 'Oranye' }
};
const ES = {
  uPass: 'PASAR', uDrawHint: 'Toca el mazo para robar', uPlayHint: 'Juega una carta', uChoose: 'Elige un color', uDrawn: 'Juégala o pasa', uCards: '{n} cartas', uOne: '¡UNO!', uSkip: '{n} fue saltado', uRev: 'Sentido invertido', uD2: '{n} roba 2', uD4: '{n} roba 4', uDraw: '{n} robó una carta', uWild: '{n} eligió {c}', uDeck: 'Mazo', r_uno_1: 'Iguala la carta de arriba por color o número', r_uno_2: 'Saltar, Reversa, +2 y Comodín cambian el juego', r_uno_3: 'Gana quien se quede sin cartas primero', games: 'Juegos', gamesDesc: 'Ludo, Serpientes y Escaleras y más', soon: 'pronto', g_ludo: 'Ludo', g_snakes: 'Serpientes y Escaleras', g_uno: 'Uno', g_chess: 'Ajedrez', g_poker: 'Póker', r_snakes_1: 'Tira el dado y avanza esas casillas', r_snakes_2: 'Las escaleras suben, las serpientes bajan', r_snakes_3: 'Necesitas el número exacto para llegar a 100 · un 6 tira otra vez', sLadder: '¡{n} subió una escalera!', sSnake: '¡{n} fue mordido por una serpiente!', needTwo: 'Se necesitan al menos {n} jugadores', choose: 'Elige qué hacer juntos', musicDesc: 'Escuchen canciones juntos, cola y letras en vivo', ludoDesc: 'Ludo clásico con amigos, de 2 a 4 jugadores', active: 'ACTIVO', listening: '{n} escuchando', ludoStats: '{r} salas abiertas · {p} jugando', idle: 'Nada sonando', music: 'Música', musicSub: 'Escucha juntos en voz', ludo: 'Ludo', ludoSub: 'Juega con amigos',
  back: 'Atrás', language: 'Idioma', done: 'LISTO', create: '+ CREAR SALA', openRooms: 'SALAS ABIERTAS',
  roomsCount: '{r} salas · {p} jugadores', noRooms: 'Aún no hay salas. ¡Crea una!', join: 'UNIRSE', full: 'LLENA', watch: 'VER', playingNow: 'JUGANDO',
  waitingRoom: 'SALA DE ESPERA', playersCount: '{n}/{m} jugadores', empty: 'Vacío', invite: 'INVITAR AMIGOS', waiting: 'ESPERANDO', ready: 'LISTO', you: 'Tú',
  rules: 'REGLAS', rule1: 'Saca un 6 para salir de casa y tira otra vez', rule2: 'Caer sobre un rival lo captura (las casillas con estrella son seguras)', rule3: 'Necesitas el número exacto para llegar al centro',
  leave: 'SALIR', start: 'EMPEZAR', hostStarts: 'Esperando a que el anfitrión empiece…', watching: 'Estás viendo',
  yourTurn: 'TU TURNO', tap: 'TOCA', turnOf: 'Turno de {n}', rolled: 'Sacó {n}', tapToken: 'Toca una ficha brillante', tapDice: 'Toca el dado para tirar',
  atHome: '{n} en casa', finished: '{n} terminadas', left: 'Salió', wins: '¡{n} gana!', youWin: '¡Ganaste!', playAgain: 'JUGAR OTRA VEZ', toLobby: 'LOBBY',
  moved: '{n} movió', captured: '{n} volvió a casa', sixes: 'Tres 6 seguidos — turno perdido', nomove: 'Sin movimientos', loading: 'Cargando…',
  changeColor: 'Toca un asiento vacío para cambiar de color', roomGone: 'Esa sala ya no existe.', host: 'Anfitrión', turnN: 'Turno {n}', menu: 'Menú', cc: { r: 'Rojo', g: 'Verde', y: 'Amarillo', b: 'Azul', p: 'Morado', o: 'Naranja' }
};
const PT = {
  uPass: 'PASSAR', uDrawHint: 'Toque no baralho para comprar', uPlayHint: 'Jogue uma carta', uChoose: 'Escolha uma cor', uDrawn: 'Jogue ou passe', uCards: '{n} cartas', uOne: 'UNO!', uSkip: '{n} foi pulado', uRev: 'Sentido invertido', uD2: '{n} compra 2', uD4: '{n} compra 4', uDraw: '{n} comprou uma carta', uWild: '{n} escolheu {c}', uDeck: 'Baralho', r_uno_1: 'Combine a carta do topo por cor ou número', r_uno_2: 'Pular, Inverter, +2 e Coringa mudam o jogo', r_uno_3: 'Vence quem ficar sem cartas primeiro', games: 'Jogos', gamesDesc: 'Ludo, Cobras e Escadas e mais', soon: 'em breve', g_ludo: 'Ludo', g_snakes: 'Cobras e Escadas', g_uno: 'Uno', g_chess: 'Xadrez', g_poker: 'Pôquer', r_snakes_1: 'Jogue o dado e ande essas casas', r_snakes_2: 'Escadas sobem, cobras descem', r_snakes_3: 'Precisa do número exato para chegar a 100 · um 6 joga de novo', sLadder: '{n} subiu uma escada!', sSnake: '{n} foi mordido por uma cobra!', needTwo: 'São necessários pelo menos {n} jogadores', choose: 'Escolha o que fazer juntos', musicDesc: 'Ouçam músicas juntos, fila e letras ao vivo', ludoDesc: 'Ludo clássico com amigos, de 2 a 4 jogadores', active: 'ATIVO', listening: '{n} ouvindo', ludoStats: '{r} salas abertas · {p} jogando', idle: 'Nada tocando', music: 'Música', musicSub: 'Ouçam juntos no voice', ludo: 'Ludo', ludoSub: 'Jogue com amigos',
  back: 'Voltar', language: 'Idioma', done: 'PRONTO', create: '+ CRIAR SALA', openRooms: 'SALAS ABERTAS',
  roomsCount: '{r} salas · {p} jogadores', noRooms: 'Ainda não há salas. Crie uma!', join: 'ENTRAR', full: 'CHEIA', watch: 'ASSISTIR', playingNow: 'JOGANDO',
  waitingRoom: 'SALA DE ESPERA', playersCount: '{n}/{m} jogadores', empty: 'Vazio', invite: 'CONVIDAR AMIGOS', waiting: 'AGUARDANDO', ready: 'PRONTO', you: 'Você',
  rules: 'REGRAS', rule1: 'Tire 6 para sair de casa e jogue de novo', rule2: 'Cair em um adversário o captura (casas com estrela são seguras)', rule3: 'Você precisa do número exato para chegar ao centro',
  leave: 'SAIR', start: 'COMEÇAR', hostStarts: 'Aguardando o anfitrião começar…', watching: 'Você está assistindo',
  yourTurn: 'SUA VEZ', tap: 'TOQUE', turnOf: 'Vez de {n}', rolled: 'Tirou {n}', tapToken: 'Toque em uma peça brilhante', tapDice: 'Toque no dado para jogar',
  atHome: '{n} em casa', finished: '{n} chegaram', left: 'Saiu', wins: '{n} venceu!', youWin: 'Você venceu!', playAgain: 'JOGAR DE NOVO', toLobby: 'LOBBY',
  moved: '{n} moveu', captured: '{n} voltou para casa', sixes: 'Três 6 seguidos — vez perdida', nomove: 'Sem jogadas', loading: 'Carregando…',
  changeColor: 'Toque em um lugar vazio para trocar de cor', roomGone: 'Essa sala não existe mais.', host: 'Anfitrião', turnN: 'Vez {n}', menu: 'Menu', cc: { r: 'Vermelho', g: 'Verde', y: 'Amarelo', b: 'Azul', p: 'Roxo', o: 'Laranja' }
};
const FR = {
  uPass: 'PASSER', uDrawHint: 'Touche la pioche pour piocher', uPlayHint: 'Joue une carte', uChoose: 'Choisis une couleur', uDrawn: 'Joue-la ou passe', uCards: '{n} cartes', uOne: 'UNO !', uSkip: '{n} est sauté', uRev: 'Sens inversé', uD2: '{n} pioche 2', uD4: '{n} pioche 4', uDraw: '{n} a pioché', uWild: '{n} a choisi {c}', uDeck: 'Pioche', r_uno_1: 'Joue une carte de même couleur ou même numéro', r_uno_2: 'Passe, Inversion, +2 et Joker changent la partie', r_uno_3: 'Le premier sans cartes gagne', games: 'Jeux', gamesDesc: 'Ludo, Serpents et Échelles et plus', soon: 'bientôt', g_ludo: 'Ludo', g_snakes: 'Serpents et Échelles', g_uno: 'Uno', g_chess: 'Échecs', g_poker: 'Poker', r_snakes_1: 'Lance le dé et avance de ce nombre de cases', r_snakes_2: 'Les échelles montent, les serpents font descendre', r_snakes_3: 'Il faut le nombre exact pour arriver à 100 · un 6 rejoue', sLadder: '{n} a monté une échelle !', sSnake: '{n} a été mordu par un serpent !', needTwo: 'Il faut au moins {n} joueurs', choose: 'Choisissez quoi faire ensemble', musicDesc: "Écoutez des titres ensemble, file d'attente et paroles en direct", ludoDesc: 'Ludo classique entre amis, de 2 à 4 joueurs', active: 'ACTIF', listening: "{n} à l'écoute", ludoStats: '{r} salons ouverts · {p} en jeu', idle: 'Rien en lecture', music: 'Musique', musicSub: 'Écoutez ensemble en vocal', ludo: 'Ludo', ludoSub: 'Joue avec tes amis',
  back: 'Retour', language: 'Langue', done: 'OK', create: '+ CRÉER UN SALON', openRooms: 'SALONS OUVERTS',
  roomsCount: '{r} salons · {p} joueurs', noRooms: 'Aucun salon. Crée-en un !', join: 'REJOINDRE', full: 'PLEIN', watch: 'REGARDER', playingNow: 'EN JEU',
  waitingRoom: "SALLE D'ATTENTE", playersCount: '{n}/{m} joueurs', empty: 'Vide', invite: 'INVITER DES AMIS', waiting: 'EN ATTENTE', ready: 'PRÊT', you: 'Toi',
  rules: 'RÈGLES', rule1: 'Fais un 6 pour sortir de la maison et rejoue', rule2: 'Tomber sur un adversaire le capture (les cases étoile sont sûres)', rule3: 'Il faut le nombre exact pour arriver au centre',
  leave: 'QUITTER', start: 'COMMENCER', hostStarts: "En attente du lancement par l'hôte…", watching: 'Tu regardes',
  yourTurn: 'À TOI', tap: 'TOUCHE', turnOf: 'Tour de {n}', rolled: 'A fait {n}', tapToken: 'Touche un pion lumineux', tapDice: 'Touche le dé pour lancer',
  atHome: '{n} à la maison', finished: '{n} arrivés', left: 'Parti', wins: '{n} gagne !', youWin: 'Tu as gagné !', playAgain: 'REJOUER', toLobby: 'LOBBY',
  moved: '{n} a avancé', captured: '{n} est renvoyé à la maison', sixes: 'Trois 6 de suite — tour perdu', nomove: 'Aucun coup possible', loading: 'Chargement…',
  changeColor: 'Touche un siège vide pour changer de couleur', roomGone: "Ce salon n'existe plus.", host: 'Hôte', turnN: 'Tour {n}', menu: 'Menu', cc: { r: 'Rouge', g: 'Vert', y: 'Jaune', b: 'Bleu', p: 'Violet', o: 'Orange' }
};
const TABLE = { en: EN, id: ID, es: ES, pt: PT, fr: FR };

let lang = 'en';
try { const v = localStorage.getItem('soza.lang'); if (TABLE[v]) lang = v; } catch { /* penyimpanan diblokir */ }
const subs = new Set();
export const getLang = () => lang;
export const onLang = (fn) => { subs.add(fn); return () => subs.delete(fn); };
export function setLang(id) {
  if (!TABLE[id] || id === lang) return;
  lang = id;
  try { localStorage.setItem('soza.lang', id); } catch { /* abaikan */ }
  subs.forEach((fn) => fn(id));
}
export function t(key, vars) {
  const v = (TABLE[lang][key] ?? EN[key] ?? key);
  if (typeof v !== 'string') return v;
  return vars ? v.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? '')) : v;
}
