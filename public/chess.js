// ============================================================
// 客户端 - 中国象棋网络对战 (完整版)
// ============================================================

// -------- 常量 ----------
const RED = 'RED';
const BLACK = 'BLACK';
const KING = 'KING';
const ADVISOR = 'ADVISOR';
const ELEPHANT = 'ELEPHANT';
const ROOK = 'ROOK';
const KNIGHT = 'KNIGHT';
const CANNON = 'CANNON';
const PAWN = 'PAWN';

const PIECE_NAMES = {
    RED: { KING: '帅', ADVISOR: '仕', ELEPHANT: '相', ROOK: '车', KNIGHT: '马', CANNON: '炮', PAWN: '兵' },
    BLACK: { KING: '将', ADVISOR: '士', ELEPHANT: '象', ROOK: '车', KNIGHT: '马', CANNON: '砲', PAWN: '卒' }
};

const COLS = 9;
const ROWS = 10;

// -------- DOM 引用 ----------
const canvas = document.getElementById('boardCanvas');
const ctx = canvas.getContext('2d');
const turnDot = document.getElementById('turnDot');
const turnText = document.getElementById('turnText');
const moveLog = document.getElementById('moveLog');
const checkNotify = document.getElementById('checkNotify');
const roomIdDisplay = document.getElementById('roomIdDisplay');
const roleDisplay = document.getElementById('roleDisplay');
const gameContainer = document.getElementById('gameContainer');
const loginModal = document.getElementById('loginModal');
const loginUsername = document.getElementById('loginUsername');
const loginPassword = document.getElementById('loginPassword');
const loginBtn = document.getElementById('loginBtn');
const registerBtn = document.getElementById('registerBtn');
const loginError = document.getElementById('loginError');
const roomModal = document.getElementById('roomModal');
const roomInput = document.getElementById('roomInput');
const createBtn = document.getElementById('createBtn');
const joinBtn = document.getElementById('joinBtn');
const btnCopyRoom = document.getElementById('btnCopyRoom');
const btnRestart = document.getElementById('btnRestart');
const roomError = document.getElementById('roomError');
const chatInput = document.getElementById('chatInput');
const sendChatBtn = document.getElementById('sendChatBtn');
const chatMessages = document.getElementById('chatMessages');
const resignBtn = document.getElementById('resignBtn');
const drawBtn = document.getElementById('drawBtn');
const replayBtn = document.getElementById('replayBtn');
const replayControls = document.getElementById('replayControls');
const replayPrev = document.getElementById('replayPrev');
const replayNext = document.getElementById('replayNext');
const replayIndex = document.getElementById('replayIndex');
const replayExit = document.getElementById('replayExit');

const CELL_SIZE = canvas.width / (COLS + 1);
const PADDING = CELL_SIZE;
const PIECE_RADIUS = CELL_SIZE * 0.42;

// -------- 全局状态 ----------
let board = [];
let currentTurn = RED;
let gameOver = false;
let myColor = null;        // RED 或 BLACK
let myRoomId = null;
let myUsername = null;
let selectedPos = null;
let legalMovesForSelected = [];
let moveHistory = [];
let isMyTurn = false;

// 复盘相关
let isReplayMode = false;
let replayHistory = [];
let replayStep = 0;
let finalBoard = null;
let finalHistory = [];

// -------- Socket ----------
const socket = io();

// -------- 工具函数 ----------
function getPieceName(piece) {
    if (!piece) return '';
    const names = piece.color === RED ? PIECE_NAMES.RED : PIECE_NAMES.BLACK;
    return names[piece.type] || '';
}

function cloneBoard(b) {
    return b.map(row => row.map(p => p ? { ...p } : null));
}

function initBoard() {
    const b = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    const backRowBlack = [ROOK, KNIGHT, ELEPHANT, ADVISOR, KING, ADVISOR, ELEPHANT, KNIGHT, ROOK];
    for (let c = 0; c < 9; c++) {
        b[0][c] = { type: backRowBlack[c], color: BLACK };
        b[9][c] = { type: backRowBlack[c], color: RED };
    }
    b[2][1] = { type: CANNON, color: BLACK };
    b[2][7] = { type: CANNON, color: BLACK };
    b[7][1] = { type: CANNON, color: RED };
    b[7][7] = { type: CANNON, color: RED };
    for (let c = 0; c < 9; c += 2) {
        b[3][c] = { type: PAWN, color: BLACK };
        b[6][c] = { type: PAWN, color: RED };
    }
    return b;
}

function makeMove(b, move) {
    const sim = cloneBoard(b);
    sim[move.toRow][move.toCol] = sim[move.fromRow][move.fromCol];
    sim[move.fromRow][move.fromCol] = null;
    return sim;
}

// -------- 绘制函数 (同本地版) ----------
function drawBoard() {
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#d4a76a');
    grad.addColorStop(1, '#c49a5e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = '#5a3d2b';
    ctx.lineWidth = 1.2;
    for (let r = 0; r < ROWS; r++) {
        const y = PADDING + r * CELL_SIZE;
        ctx.beginPath();
        ctx.moveTo(PADDING, y);
        ctx.lineTo(PADDING + (COLS - 1) * CELL_SIZE, y);
        ctx.stroke();
    }
    for (let c = 0; c < COLS; c++) {
        const x = PADDING + c * CELL_SIZE;
        if (c === 0 || c === COLS - 1) {
            ctx.beginPath();
            ctx.moveTo(x, PADDING);
            ctx.lineTo(x, PADDING + (ROWS - 1) * CELL_SIZE);
            ctx.stroke();
        } else {
            ctx.beginPath();
            ctx.moveTo(x, PADDING);
            ctx.lineTo(x, PADDING + 4 * CELL_SIZE);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x, PADDING + 5 * CELL_SIZE);
            ctx.lineTo(x, PADDING + 9 * CELL_SIZE);
            ctx.stroke();
        }
    }
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(PADDING + 3 * CELL_SIZE, PADDING);
    ctx.lineTo(PADDING + 5 * CELL_SIZE, PADDING + 2 * CELL_SIZE);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(PADDING + 5 * CELL_SIZE, PADDING);
    ctx.lineTo(PADDING + 3 * CELL_SIZE, PADDING + 2 * CELL_SIZE);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(PADDING + 3 * CELL_SIZE, PADDING + 7 * CELL_SIZE);
    ctx.lineTo(PADDING + 5 * CELL_SIZE, PADDING + 9 * CELL_SIZE);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(PADDING + 5 * CELL_SIZE, PADDING + 7 * CELL_SIZE);
    ctx.lineTo(PADDING + 3 * CELL_SIZE, PADDING + 9 * CELL_SIZE);
    ctx.stroke();

    ctx.fillStyle = '#5a3d2b';
    ctx.font = 'bold 28px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('楚  河  汉  界', PADDING + 4 * CELL_SIZE, PADDING + 4.5 * CELL_SIZE);

    const marks = [
        [3,0],[3,2],[3,4],[3,6],[3,8],
        [6,0],[6,2],[6,4],[6,6],[6,8]
    ];
    for (const m of marks) {
        const x = PADDING + m[1] * CELL_SIZE;
        const y = PADDING + m[0] * CELL_SIZE;
        const d = 5;
        ctx.strokeStyle = '#5a3d2b';
        ctx.lineWidth = 1.5;
        const corners = [[-1,-1],[1,-1],[-1,1],[1,1]];
        for (const c of corners) {
            const cx = x + c[0] * d;
            const cy = y + c[1] * d;
            ctx.beginPath();
            ctx.moveTo(cx, cy + c[1] * d);
            ctx.lineTo(cx, cy);
            ctx.lineTo(cx + c[0] * d, cy);
            ctx.stroke();
        }
    }
    const cannonMarks = [[2,1],[2,7],[7,1],[7,7]];
    for (const m of cannonMarks) {
        const x = PADDING + m[1] * CELL_SIZE;
        const y = PADDING + m[0] * CELL_SIZE;
        const d = 6;
        ctx.strokeStyle = '#5a3d2b';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x - d, y);
        ctx.lineTo(x + d, y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x, y - d);
        ctx.lineTo(x, y + d);
        ctx.stroke();
    }

    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            const piece = board[r][c];
            if (!piece) continue;
            const x = PADDING + c * CELL_SIZE;
            const y = PADDING + r * CELL_SIZE;
            const isSelected = selectedPos && selectedPos.row === r && selectedPos.col === c;
            const isLegalTarget = legalMovesForSelected.some(m => m.toRow === r && m.toCol === c);
            drawPiece(x, y, piece, isSelected, isLegalTarget);
        }
    }
    for (const m of legalMovesForSelected) {
        const x = PADDING + m.toCol * CELL_SIZE;
        const y = PADDING + m.toRow * CELL_SIZE;
        if (!board[m.toRow][m.toCol]) {
            ctx.fillStyle = 'rgba(0, 200, 80, 0.45)';
            ctx.beginPath();
            ctx.arc(x, y, 10, 0, Math.PI * 2);
            ctx.fill();
        } else {
            ctx.strokeStyle = 'rgba(255, 50, 50, 0.7)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(x, y, PIECE_RADIUS + 4, 0, Math.PI * 2);
            ctx.stroke();
        }
    }
}

function drawPiece(x, y, piece, selected, isTarget) {
    const radius = PIECE_RADIUS;
    const isRed = piece.color === RED;
    ctx.shadowColor = 'rgba(0,0,0,0.4)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 3;
    if (selected) {
        ctx.shadowColor = 'rgba(255, 215, 0, 0.8)';
        ctx.shadowBlur = 20;
    } else if (isTarget) {
        ctx.shadowColor = 'rgba(255, 100, 100, 0.6)';
        ctx.shadowBlur = 16;
    }
    const grad = ctx.createRadialGradient(
        x - radius * 0.25, y - radius * 0.3, radius * 0.1,
        x, y, radius
    );
    if (isRed) {
        grad.addColorStop(0, '#f5b0b0');
        grad.addColorStop(0.5, '#d43d3d');
        grad.addColorStop(1, '#8a1a1a');
    } else {
        grad.addColorStop(0, '#666');
        grad.addColorStop(0.5, '#2a2a2a');
        grad.addColorStop(1, '#111');
    }
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = isRed ? '#6a1a1a' : '#222';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.78, 0, Math.PI * 2);
    ctx.strokeStyle = isRed ? 'rgba(255,200,150,0.3)' : 'rgba(200,200,200,0.2)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const hl = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.35, 0, x - radius * 0.3, y - radius * 0.35, radius * 0.6);
    hl.addColorStop(0, isRed ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.15)');
    hl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = hl;
    ctx.fill();
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetX = 1;
    ctx.shadowOffsetY = 1;
    const name = getPieceName(piece);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${radius * 1.2}px "KaiTi","STKaiti","SimSun",serif`;
    ctx.fillStyle = isRed ? '#f7e8d0' : '#e8e0d0';
    ctx.fillText(name, x + 1, y + 1);
    ctx.fillStyle = isRed ? '#1a0a0a' : '#d0c8b0';
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillText(name, x, y);
    if (selected) {
        ctx.strokeStyle = 'rgba(255, 215, 0, 0.7)';
        ctx.lineWidth = 3;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(x, y, radius + 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
    }
}

// -------- UI 更新 ----------
function updateUI(statusMsg, isGameOverFlag, inCheck) {
    turnDot.className = 'turn-dot ' + (currentTurn === RED ? 'red' : 'black');
    turnText.textContent = currentTurn === RED ? '红方' : '黑方';
    turnText.className = 'status-text ' + (currentTurn === RED ? 'red' : 'black');

    if (!isGameOverFlag && inCheck) {
        checkNotify.innerHTML = '<span class="check-notify">⚡ 将军!</span>';
    } else {
        checkNotify.textContent = '';
    }

    let msg = statusMsg || '';
    if (moveHistory.length > 0) {
        const last = moveHistory[moveHistory.length - 1];
        const colorName = last.color === RED ? '红' : '黑';
        msg = colorName + ' ' + last.notation + (msg ? ' | ' + msg : '');
    }
    moveLog.innerHTML = '📜 ' + (msg || '等待对手...');

    if (!gameOver && myColor) {
        if (myColor === currentTurn) {
            moveLog.innerHTML += ' 👈 轮到你了';
        } else {
            moveLog.innerHTML += ' ⏳ 等待对手...';
        }
    }
    drawBoard();
}

// -------- 从服务器同步状态 ----------
function syncState(data) {
    board = data.board;
    currentTurn = data.turn;
    gameOver = data.gameOver || false;
    if (data.history) {
        moveHistory = data.history;
    }
    const inCheck = data.inCheck || false;
    selectedPos = null;
    legalMovesForSelected = [];
    updateUI(null, gameOver, inCheck);
    if (gameOver) {
        checkNotify.textContent = '🏁 游戏结束';
    }
}

// -------- 坐标转换 ----------
function getGridPos(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (clientX - rect.left) * scaleX;
    const y = (clientY - rect.top) * scaleY;
    const col = Math.round((x - PADDING) / CELL_SIZE);
    const row = Math.round((y - PADDING) / CELL_SIZE);
    if (row >= 0 && row < ROWS && col >= 0 && col < COLS) {
        const cx = PADDING + col * CELL_SIZE;
        const cy = PADDING + row * CELL_SIZE;
        const dist = Math.hypot(x - cx, y - cy);
        if (dist < CELL_SIZE * 0.55) return { row, col };
    }
    return null;
}

// -------- 玩家点击 (发送走法给服务器) ----------
function handleClick(row, col) {
    if (isReplayMode) return;
    if (gameOver) return;
    if (!myColor) return;
    if (myColor !== currentTurn) {
        moveLog.innerHTML = '📜 <span style="color:#ffaa66;">⏳ 等待对手走棋...</span>';
        return;
    }

    const piece = board[row][col];
    if (piece && piece.color === myColor) {
        selectedPos = { row, col };
        // 本地简单高亮，不显示走法预览（因为走法由服务器验证）
        drawBoard();
        // 画一个选中圈
        const x = PADDING + col * CELL_SIZE;
        const y = PADDING + row * CELL_SIZE;
        ctx.strokeStyle = 'rgba(255,215,0,0.8)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, PIECE_RADIUS + 6, 0, Math.PI * 2);
        ctx.stroke();
        return;
    }

    if (selectedPos) {
        const from = selectedPos;
        socket.emit('make_move', {
            roomId: myRoomId,
            fromRow: from.row,
            fromCol: from.col,
            toRow: row,
            toCol: col
        });
        selectedPos = null;
        moveLog.innerHTML = '📜 <span style="color:#ffaa66;">⏳ 走棋中...</span>';
        drawBoard();
        return;
    }

    selectedPos = null;
    drawBoard();
}

// -------- 聊天 ----------
function sendChat() {
    const msg = chatInput.value.trim();
    if (!msg || !myRoomId) return;
    socket.emit('chat_message', { roomId: myRoomId, message: msg });
    chatInput.value = '';
}
sendChatBtn.addEventListener('click', sendChat);
chatInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChat(); });

// -------- 认输 ----------
resignBtn.addEventListener('click', () => {
    if (!myRoomId || gameOver || isReplayMode) return;
    if (confirm('确定认输吗？')) {
        socket.emit('resign', { roomId: myRoomId });
    }
});

// -------- 求和 ----------
drawBtn.addEventListener('click', () => {
    if (!myRoomId || gameOver || isReplayMode) return;
    socket.emit('offer_draw', { roomId: myRoomId });
});

// -------- 复盘功能 ----------
function applyReplayStep(step) {
    board = initBoard();
    for (let i = 0; i < step; i++) {
        const entry = replayHistory[i];
        board = makeMove(board, entry.move);
    }
    drawBoard();
    replayIndex.textContent = `${step}/${replayHistory.length}`;
    if (step > 0) {
        const last = replayHistory[step-1];
        const colorName = last.color === RED ? '红' : '黑';
        moveLog.innerHTML = `📜 复盘: ${colorName} ${last.notation}`;
    } else {
        moveLog.innerHTML = '📜 复盘: 初始局面';
    }
}

replayBtn.addEventListener('click', () => {
    if (!replayHistory.length) return;
    isReplayMode = true;
    replayControls.style.display = 'flex';
    replayBtn.style.display = 'none';
    replayStep = 0;
    applyReplayStep(0);
});

replayPrev.addEventListener('click', () => {
    if (replayStep > 0) {
        replayStep--;
        applyReplayStep(replayStep);
    }
});
replayNext.addEventListener('click', () => {
    if (replayStep < replayHistory.length) {
        replayStep++;
        applyReplayStep(replayStep);
    }
});
replayExit.addEventListener('click', () => {
    isReplayMode = false;
    replayControls.style.display = 'none';
    replayBtn.style.display = 'inline-block';
    // 恢复到最终局面
    if (finalBoard && finalHistory) {
        board = cloneBoard(finalBoard);
        moveHistory = finalHistory.slice();
        gameOver = true;
        drawBoard();
        updateUI('复盘已退出', true, false);
    }
});

// -------- Canvas 事件 ----------
canvas.addEventListener('click', (e) => {
    const pos = getGridPos(e.clientX, e.clientY);
    if (pos) handleClick(pos.row, pos.col);
});
canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    const pos = getGridPos(touch.clientX, touch.clientY);
    if (pos) handleClick(pos.row, pos.col);
}, { passive: false });

// -------- 复制房间号 ----------
btnCopyRoom.addEventListener('click', () => {
    if (myRoomId) {
        navigator.clipboard.writeText(myRoomId).then(() => {
            moveLog.innerHTML = '📜 <span style="color:#a8d8a8;">✅ 房间号已复制</span>';
        }).catch(() => {
            const input = document.createElement('input');
            input.value = myRoomId;
            document.body.appendChild(input);
            input.select();
            document.execCommand('copy');
            document.body.removeChild(input);
            moveLog.innerHTML = '📜 <span style="color:#a8d8a8;">✅ 房间号已复制</span>';
        });
    }
});

// -------- 重新开始 (仅房主) ----------
btnRestart.addEventListener('click', () => {
    if (!myRoomId || isReplayMode) return;
    if (confirm('确定重新开始吗？')) {
        socket.emit('restart_game', { roomId: myRoomId });
    }
});

// ============================================================
// Socket 事件监听
// ============================================================

// 连接
socket.on('connect', () => {
    console.log('已连接到服务器');
});

socket.on('disconnect', () => {
    alert('与服务器断开连接，请刷新页面重试');
});

// ----- 登录/注册 -----
loginBtn.addEventListener('click', () => {
    const user = loginUsername.value.trim();
    const pass = loginPassword.value.trim();
    if (!user || !pass) { loginError.textContent = '请输入用户名和密码'; return; }
    socket.emit('login', { username: user, password: pass });
});
registerBtn.addEventListener('click', () => {
    const user = loginUsername.value.trim();
    const pass = loginPassword.value.trim();
    if (!user || !pass) { loginError.textContent = '请输入用户名和密码'; return; }
    socket.emit('register', { username: user, password: pass });
});
loginUsername.addEventListener('keydown', (e) => { if (e.key === 'Enter') loginBtn.click(); });
loginPassword.addEventListener('keydown', (e) => { if (e.key === 'Enter') loginBtn.click(); });

socket.on('login_success', (data) => {
    myUsername = data.username;
    loginModal.style.display = 'none';
    roomModal.style.display = 'flex';
    loginError.textContent = '';
    console.log('登录成功:', myUsername);
});
socket.on('login_failed', (msg) => { loginError.textContent = msg; });
socket.on('register_success', (data) => {
    loginError.textContent = `注册成功！请登录 (${data.username})`;
    loginUsername.value = data.username;
    loginPassword.value = '';
});
socket.on('register_failed', (msg) => { loginError.textContent = msg; });

// ----- 房间 -----
createBtn.addEventListener('click', () => {
    roomError.textContent = '';
    socket.emit('create_room');
});
joinBtn.addEventListener('click', () => {
    const roomId = roomInput.value.trim();
    if (!roomId) { roomError.textContent = '请输入房间号'; return; }
    roomError.textContent = '';
    socket.emit('join_room', { roomId });
});
roomInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') joinBtn.click(); });

socket.on('room_created', (data) => {
    myRoomId = data.roomId;
    myColor = data.color;
    board = data.board;
    currentTurn = data.turn;
    gameOver = data.gameOver;
    roomModal.style.display = 'none';
    gameContainer.style.display = 'flex';
    roomIdDisplay.textContent = myRoomId;
    roleDisplay.textContent = myColor === RED ? '红方 (先手)' : '黑方';
    moveHistory = [];
    updateUI('🏠 房间已创建，等待对手加入...', false, false);
});

socket.on('room_joined', (data) => {
    myRoomId = data.roomId;
    myColor = data.color;
    board = data.board;
    currentTurn = data.turn;
    gameOver = data.gameOver;
    roomModal.style.display = 'none';
    gameContainer.style.display = 'flex';
    roomIdDisplay.textContent = myRoomId;
    roleDisplay.textContent = myColor === RED ? '红方 (先手)' : '黑方';
    moveHistory = [];
    updateUI('🏠 已加入房间，等待开始...', false, false);
});

socket.on('opponent_joined', (data) => {
    board = data.board;
    currentTurn = data.turn;
    gameOver = data.gameOver;
    updateUI('👋 对手已加入！游戏开始', false, false);
});

socket.on('game_start', (data) => {
    board = data.board;
    currentTurn = data.turn;
    gameOver = data.gameOver;
    moveHistory = [];
    finalBoard = null;
    finalHistory = [];
    replayBtn.style.display = 'none';
    replayControls.style.display = 'none';
    isReplayMode = false;
    const msg = myColor === RED ? '红方先行' : '等待对手走棋';
    updateUI('🎮 游戏开始！' + msg, false, false);
});

// ----- 走棋状态更新 -----
socket.on('update_state', (data) => {
    board = data.board;
    currentTurn = data.turn;
    gameOver = data.gameOver;
    moveHistory = data.history || [];
    const inCheck = data.inCheck || false;
    selectedPos = null;
    updateUI(null, gameOver, inCheck);
});

// ----- 游戏结束 -----
socket.on('game_over', (data) => {
    board = data.board;
    moveHistory = data.history || [];
    gameOver = true;
    finalBoard = cloneBoard(board);
    finalHistory = data.history.slice();
    selectedPos = null;
    updateUI(`🏆 ${data.winner} 获胜！`, true, false);
    checkNotify.textContent = `🏆 ${data.winner} ！`;
    moveLog.innerHTML = `📜 🏆 ${data.winner} ！ (${data.reason || ''})`;
    replayBtn.style.display = 'inline-block';
    replayHistory = data.history.slice();
    replayStep = 0;
    isReplayMode = false;
    replayControls.style.display = 'none';
});

// ----- 聊天 -----
socket.on('chat_message', (data) => {
    const div = document.createElement('div');
    div.textContent = `${data.sender}: ${data.message}`;
    chatMessages.appendChild(div);
    chatMessages.scrollTop = chatMessages.scrollHeight;
});

// ----- 求和 -----
socket.on('draw_offered', (data) => {
    if (confirm(`${data.from} 请求和棋，是否同意？`)) {
        socket.emit('respond_draw', { roomId: myRoomId, accept: true });
    } else {
        socket.emit('respond_draw', { roomId: myRoomId, accept: false });
    }
});
socket.on('draw_sent', (data) => {
    moveLog.innerHTML = '📜 ' + data.message;
});
socket.on('draw_declined', (data) => {
    moveLog.innerHTML = `📜 ${data.by} 拒绝了求和`;
});
socket.on('draw_responded', (data) => {
    moveLog.innerHTML = '📜 ' + data.message;
});

// ----- 对手离开 -----
socket.on('opponent_left', (msg) => {
    gameOver = true;
    updateUI('❌ ' + msg, true, false);
    checkNotify.textContent = '对手已离开';
    moveLog.innerHTML = '📜 ❌ 对手已断开连接';
});

// ----- 错误 -----
socket.on('error', (msg) => {
    roomError.textContent = '❌ ' + msg;
    setTimeout(() => { roomError.textContent = ''; }, 4000);
    moveLog.innerHTML = '📜 <span style="color:#ff6b6b;">⚠️ ' + msg + '</span>';
});

// ============================================================
// 初始化
// ============================================================
console.log('中国象棋网络客户端已启动 (完整版)');
console.log('请先登录，然后创建或加入房间。');