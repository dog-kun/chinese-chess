const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { v4: uuidv4 } = require('uuid');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",   // 或者指定你的前端域名
        methods: ["GET", "POST"]
    }
});

app.use(express.static('public'));

// ============================================================
// 用户管理 (内存存储)
// ============================================================
const users = {}; // { username: password }

// ============================================================
// 中国象棋核心逻辑 (与之前相同)
// ============================================================
const RED = 'RED';
const BLACK = 'BLACK';
const KING = 'KING';
const ADVISOR = 'ADVISOR';
const ELEPHANT = 'ELEPHANT';
const ROOK = 'ROOK';
const KNIGHT = 'KNIGHT';
const CANNON = 'CANNON';
const PAWN = 'PAWN';

const COLS = 9;
const ROWS = 10;

function createPiece(type, color) { return { type, color }; }
function onBoard(row, col) { return row >= 0 && row < ROWS && col >= 0 && col < COLS; }
function inRedPalace(row, col) { return row >= 7 && row <= 9 && col >= 3 && col <= 5; }
function inBlackPalace(row, col) { return row >= 0 && row <= 2 && col >= 3 && col <= 5; }
function cloneBoard(b) { return b.map(row => row.map(p => p ? { ...p } : null)); }
function findKing(b, color) {
    for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++) {
            const p = b[r][c];
            if (p && p.type === KING && p.color === color) return { row: r, col: c };
        }
    return null;
}
function initBoard() {
    const b = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    const backRowBlack = [ROOK, KNIGHT, ELEPHANT, ADVISOR, KING, ADVISOR, ELEPHANT, KNIGHT, ROOK];
    for (let c = 0; c < 9; c++) {
        b[0][c] = createPiece(backRowBlack[c], BLACK);
        b[9][c] = createPiece(backRowBlack[c], RED);
    }
    b[2][1] = createPiece(CANNON, BLACK);
    b[2][7] = createPiece(CANNON, BLACK);
    b[7][1] = createPiece(CANNON, RED);
    b[7][7] = createPiece(CANNON, RED);
    for (let c = 0; c < 9; c += 2) {
        b[3][c] = createPiece(PAWN, BLACK);
        b[6][c] = createPiece(PAWN, RED);
    }
    return b;
}
function generateMovesForPiece(b, row, col) {
    const piece = b[row][col];
    if (!piece) return [];
    const { type, color } = piece;
    const moves = [];
    const addMove = (r, c) => {
        if (onBoard(r, c) && (!b[r][c] || b[r][c].color !== color)) {
            moves.push({ fromRow: row, fromCol: col, toRow: r, toCol: c });
        }
    };
    switch (type) {
        case KING: {
            const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
            const palace = color === RED ? inRedPalace : inBlackPalace;
            for (const d of dirs) {
                const nr = row + d[0], nc = col + d[1];
                if (palace(nr, nc)) addMove(nr, nc);
            }
            break;
        }
        case ADVISOR: {
            const dirs = [[1,1],[1,-1],[-1,1],[-1,-1]];
            const palace = color === RED ? inRedPalace : inBlackPalace;
            for (const d of dirs) {
                const nr = row + d[0], nc = col + d[1];
                if (palace(nr, nc)) addMove(nr, nc);
            }
            break;
        }
        case ELEPHANT: {
            const dirs = [[2,2],[2,-2],[-2,2],[-2,-2]];
            for (const d of dirs) {
                const nr = row + d[0], nc = col + d[1];
                const br = row + d[0]/2, bc = col + d[1]/2;
                if (color === RED && nr < 5) continue;
                if (color === BLACK && nr > 4) continue;
                if (onBoard(nr, nc) && !b[br][bc]) addMove(nr, nc);
            }
            break;
        }
        case KNIGHT: {
            const jumps = [[-2,-1,-1,0],[-2,1,-1,0],[2,-1,1,0],[2,1,1,0],[-1,-2,0,-1],[1,-2,0,-1],[-1,2,0,1],[1,2,0,1]];
            for (const j of jumps) {
                const nr = row + j[0], nc = col + j[1];
                const br = row + j[2], bc = col + j[3];
                if (onBoard(nr, nc) && !b[br][bc]) addMove(nr, nc);
            }
            break;
        }
        case ROOK: {
            const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
            for (const d of dirs) {
                let r = row + d[0], c = col + d[1];
                while (onBoard(r, c)) {
                    if (b[r][c]) {
                        if (b[r][c].color !== color) moves.push({ fromRow: row, fromCol: col, toRow: r, toCol: c });
                        break;
                    }
                    moves.push({ fromRow: row, fromCol: col, toRow: r, toCol: c });
                    r += d[0]; c += d[1];
                }
            }
            break;
        }
        case CANNON: {
            const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
            for (const d of dirs) {
                let r = row + d[0], c = col + d[1];
                let jumped = false;
                while (onBoard(r, c)) {
                    if (!jumped) {
                        if (b[r][c]) { jumped = true; }
                        else { moves.push({ fromRow: row, fromCol: col, toRow: r, toCol: c }); }
                    } else {
                        if (b[r][c]) {
                            if (b[r][c].color !== color) moves.push({ fromRow: row, fromCol: col, toRow: r, toCol: c });
                            break;
                        }
                    }
                    r += d[0]; c += d[1];
                }
            }
            break;
        }
        case PAWN: {
            const forward = color === RED ? -1 : 1;
            const crossed = color === RED ? row <= 4 : row >= 5;
            const nr = row + forward;
            if (onBoard(nr, col)) addMove(nr, col);
            if (crossed) {
                if (col - 1 >= 0) addMove(row, col - 1);
                if (col + 1 < COLS) addMove(row, col + 1);
            }
            break;
        }
    }
    return moves;
}
function generateAllMoves(b, color) {
    const moves = [];
    for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++) {
            const p = b[r][c];
            if (p && p.color === color) {
                const ms = generateMovesForPiece(b, r, c);
                for (const m of ms) moves.push(m);
            }
        }
    return moves;
}
function isInCheck(b, color) {
    const king = findKing(b, color);
    if (!king) return true;
    const enemy = color === RED ? BLACK : RED;
    const allMoves = generateAllMoves(b, enemy);
    for (const m of allMoves) {
        if (m.toRow === king.row && m.toCol === king.col) return true;
    }
    const otherKing = findKing(b, enemy);
    if (otherKing && otherKing.col === king.col) {
        let blocked = false;
        const minR = Math.min(king.row, otherKing.row);
        const maxR = Math.max(king.row, otherKing.row);
        for (let r = minR + 1; r < maxR; r++) {
            if (b[r][king.col]) { blocked = true; break; }
        }
        if (!blocked) return true;
    }
    return false;
}
function isValidMove(b, fromRow, fromCol, toRow, toCol, color) {
    const piece = b[fromRow][fromCol];
    if (!piece || piece.color !== color) return false;
    const sim = cloneBoard(b);
    sim[toRow][toCol] = sim[fromRow][fromCol];
    sim[fromRow][fromCol] = null;
    return !isInCheck(sim, color);
}
function getLegalMoves(b, row, col) {
    const piece = b[row][col];
    if (!piece) return [];
    const raw = generateMovesForPiece(b, row, col);
    const legal = [];
    for (const m of raw) {
        if (isValidMove(b, m.fromRow, m.fromCol, m.toRow, m.toCol, piece.color)) {
            legal.push(m);
        }
    }
    return legal;
}
function getAllLegalMoves(b, color) {
    const moves = [];
    for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++) {
            const p = b[r][c];
            if (p && p.color === color) {
                const ms = getLegalMoves(b, r, c);
                for (const m of ms) moves.push(m);
            }
        }
    return moves;
}
function isCheckmate(b, color) {
    return getAllLegalMoves(b, color).length === 0;
}
function makeMove(b, move) {
    const sim = cloneBoard(b);
    sim[move.toRow][move.toCol] = sim[move.fromRow][move.fromCol];
    sim[move.fromRow][move.fromCol] = null;
    return sim;
}

// ============================================================
// 房间管理 (扩展)
// ============================================================
const rooms = {};

function createRoom(creatorSocketId, creatorUsername) {
    const roomId = uuidv4().slice(0, 6);
    rooms[roomId] = {
        board: initBoard(),
        turn: RED,
        gameOver: false,
        players: { red: null, black: null, redUsername: null, blackUsername: null },
        history: [],
        pendingDraw: null, // { from: 'username', fromColor: 'RED'/'BLACK' }
        chatLog: []
    };
    // 先占位红方
    rooms[roomId].players.red = creatorSocketId;
    rooms[roomId].players.redUsername = creatorUsername;
    return roomId;
}

function getRoom(roomId) { return rooms[roomId]; }
function removeRoom(roomId) { delete rooms[roomId]; }

// ============================================================
// Socket.IO 事件
// ============================================================
io.on('connection', (socket) => {
    console.log(`[${socket.id}] 已连接`);
    let username = null;

    // ----- 登录/注册 -----
    socket.on('register', ({ username: user, password }) => {
        if (users[user]) {
            socket.emit('register_failed', '用户名已存在');
            return;
        }
        if (user.length < 2 || password.length < 2) {
            socket.emit('register_failed', '用户名和密码至少2个字符');
            return;
        }
        users[user] = password;
        socket.emit('register_success', { username: user });
        console.log(`[${socket.id}] 注册成功: ${user}`);
    });

    socket.on('login', ({ username: user, password }) => {
        if (!users[user] || users[user] !== password) {
            socket.emit('login_failed', '用户名或密码错误');
            return;
        }
        username = user;
        socket.username = username;
        socket.emit('login_success', { username });
        console.log(`[${socket.id}] 登录成功: ${username}`);
        // 通知客户端已有用户
    });

    // ----- 创建房间 (需登录) -----
    socket.on('create_room', () => {
        if (!socket.username) {
            socket.emit('error', '请先登录');
            return;
        }
        const roomId = createRoom(socket.id, socket.username);
        const room = getRoom(roomId);
        socket.join(roomId);
        socket.emit('room_created', {
            roomId,
            color: RED,
            board: room.board,
            turn: room.turn,
            gameOver: room.gameOver,
            username: socket.username
        });
        console.log(`[${socket.id}] 创建房间: ${roomId} (红方)`);
    });

    // ----- 加入房间 (需登录) -----
    socket.on('join_room', ({ roomId }) => {
        if (!socket.username) {
            socket.emit('error', '请先登录');
            return;
        }
        const room = getRoom(roomId);
        if (!room) {
            socket.emit('error', '房间不存在');
            return;
        }
        if (room.players.black && room.players.red) {
            socket.emit('error', '房间已满');
            return;
        }
        if (room.players.red === socket.id || room.players.black === socket.id) {
            socket.emit('error', '你已在这个房间中');
            return;
        }
        // 加入黑方
        room.players.black = socket.id;
        room.players.blackUsername = socket.username;
        socket.join(roomId);
        socket.emit('room_joined', {
            roomId,
            color: BLACK,
            board: room.board,
            turn: room.turn,
            gameOver: room.gameOver,
            username: socket.username,
            opponent: room.players.redUsername
        });

        // 通知红方对手已加入
        socket.to(roomId).emit('opponent_joined', {
            board: room.board,
            turn: room.turn,
            gameOver: room.gameOver,
            opponent: socket.username
        });

        // 广播游戏开始
        io.to(roomId).emit('game_start', {
            board: room.board,
            turn: room.turn,
            gameOver: room.gameOver,
            red: room.players.redUsername,
            black: room.players.blackUsername
        });

        console.log(`[${socket.id}] 加入房间: ${roomId} (黑方)`);
    });

    // ----- 走棋 -----
    socket.on('make_move', ({ roomId, fromRow, fromCol, toRow, toCol }) => {
        const room = getRoom(roomId);
        if (!room) { socket.emit('error', '房间不存在'); return; }
        if (room.gameOver) { socket.emit('error', '游戏已结束'); return; }

        let playerColor = null;
        if (room.players.red === socket.id) playerColor = RED;
        else if (room.players.black === socket.id) playerColor = BLACK;
        else { socket.emit('error', '你不是本局玩家'); return; }

        if (room.turn !== playerColor) { socket.emit('error', '还没轮到你'); return; }

        const piece = room.board[fromRow][fromCol];
        if (!piece || piece.color !== playerColor) { socket.emit('error', '无效的棋子'); return; }

        const legal = getLegalMoves(room.board, fromRow, fromCol);
        const found = legal.find(m => m.toRow === toRow && m.toCol === toCol);
        if (!found) { socket.emit('error', '非法走法'); return; }

        // 执行走法
        const captured = room.board[toRow][toCol];
        room.board = makeMove(room.board, found);
        room.history.push({ move: found, captured, color: playerColor, notation: getNotation(room.board, found) });

        const prevTurn = room.turn;
        room.turn = (room.turn === RED ? BLACK : RED);

        const inCheck = isInCheck(room.board, room.turn);
        const checkmate = isCheckmate(room.board, room.turn);
        if (checkmate) {
            room.gameOver = true;
            const winner = prevTurn === RED ? '红方' : '黑方';
            io.to(roomId).emit('game_over', {
                winner,
                board: room.board,
                history: room.history,
                reason: '绝杀'
            });
            console.log(`[${roomId}] 游戏结束，${winner}胜`);
            return;
        }

        // 广播更新
        io.to(roomId).emit('update_state', {
            board: room.board,
            turn: room.turn,
            gameOver: room.gameOver,
            history: room.history,
            inCheck: inCheck,
            lastMove: found
        });
    });

    // ----- 聊天 -----
    socket.on('chat_message', ({ roomId, message }) => {
        const room = getRoom(roomId);
        if (!room) return;
        if (!socket.username) return;
        const sender = socket.username;
        // 存储聊天记录（可选）
        room.chatLog.push({ sender, message, time: Date.now() });
        // 广播给同房间其他玩家（包括自己？但一般只发给对方，也可以发给自己做确认）
        socket.to(roomId).emit('chat_message', { sender, message });
        // 同时回显给自己以便显示
        socket.emit('chat_message', { sender: '你', message });
    });

    // ----- 认输 -----
    socket.on('resign', ({ roomId }) => {
        const room = getRoom(roomId);
        if (!room) { socket.emit('error', '房间不存在'); return; }
        if (room.gameOver) { socket.emit('error', '游戏已结束'); return; }
        let playerColor = null;
        if (room.players.red === socket.id) playerColor = RED;
        else if (room.players.black === socket.id) playerColor = BLACK;
        else { socket.emit('error', '你不是本局玩家'); return; }
        const winner = playerColor === RED ? '黑方' : '红方';
        room.gameOver = true;
        io.to(roomId).emit('game_over', {
            winner,
            board: room.board,
            history: room.history,
            reason: `${socket.username} 认输`
        });
        console.log(`[${roomId}] ${socket.username} 认输，${winner}胜`);
    });

    // ----- 求和 -----
    socket.on('offer_draw', ({ roomId }) => {
        const room = getRoom(roomId);
        if (!room) { socket.emit('error', '房间不存在'); return; }
        if (room.gameOver) { socket.emit('error', '游戏已结束'); return; }
        if (room.pendingDraw) {
            socket.emit('error', '已有求和请求等待处理');
            return;
        }
        let playerColor = null;
        if (room.players.red === socket.id) playerColor = RED;
        else if (room.players.black === socket.id) playerColor = BLACK;
        else { socket.emit('error', '你不是本局玩家'); return; }
        room.pendingDraw = { from: socket.username, fromColor: playerColor };
        // 通知对方
        socket.to(roomId).emit('draw_offered', { from: socket.username });
        socket.emit('draw_sent', { message: '已发送求和请求，等待对方回复' });
    });

    socket.on('respond_draw', ({ roomId, accept }) => {
        const room = getRoom(roomId);
        if (!room) return;
        if (!room.pendingDraw) {
            socket.emit('error', '没有待处理的求和请求');
            return;
        }
        if (room.gameOver) {
            room.pendingDraw = null;
            return;
        }
        // 检查是否是对方
        const isRed = room.players.red === socket.id;
        const isBlack = room.players.black === socket.id;
        if (!isRed && !isBlack) { socket.emit('error', '你不是本局玩家'); return; }
        // 不能是自己发的
        const requesterSocketId = room.pendingDraw.fromColor === RED ? room.players.red : room.players.black;
        if (requesterSocketId === socket.id) {
            socket.emit('error', '不能对自己发的求和回复');
            room.pendingDraw = null;
            return;
        }
        if (accept) {
            room.gameOver = true;
            io.to(roomId).emit('game_over', {
                winner: '和棋',
                board: room.board,
                history: room.history,
                reason: '双方同意和棋'
            });
            room.pendingDraw = null;
            console.log(`[${roomId}] 双方同意和棋`);
        } else {
            room.pendingDraw = null;
            io.to(roomId).emit('draw_declined', { by: socket.username });
            socket.emit('draw_responded', { message: '你拒绝了求和' });
        }
    });

    // ----- 重启游戏 (仅房主) -----
    socket.on('restart_game', ({ roomId }) => {
        const room = getRoom(roomId);
        if (!room) return;
        if (room.players.red !== socket.id) {
            socket.emit('error', '只有房主可以重新开始');
            return;
        }
        // 重置棋盘
        room.board = initBoard();
        room.turn = RED;
        room.gameOver = false;
        room.history = [];
        room.pendingDraw = null;
        room.chatLog = [];
        io.to(roomId).emit('game_start', {
            board: room.board,
            turn: room.turn,
            gameOver: false,
            red: room.players.redUsername,
            black: room.players.blackUsername
        });
        console.log(`[${roomId}] 由房主重新开始`);
    });

    // ----- 断开连接 -----
    socket.on('disconnect', () => {
        console.log(`[${socket.id}] 断开连接`);
        for (const [roomId, room] of Object.entries(rooms)) {
            if (room.players.red === socket.id || room.players.black === socket.id) {
                socket.to(roomId).emit('opponent_left', `${socket.username || '对手'} 已断开连接`);
                removeRoom(roomId);
                console.log(`[${roomId}] 因玩家断开已关闭`);
                break;
            }
        }
    });
});

// 辅助函数：记谱
function getNotation(b, move) {
    const piece = b[move.fromRow][move.fromCol];
    const name = piece ? (piece.color === RED ? PIECE_NAMES.RED[piece.type] : PIECE_NAMES.BLACK[piece.type]) : '';
    const captured = b[move.toRow][move.toCol];
    const action = captured ? '吃' : '走';
    const colNames = '九八七六五四三二一';
    const rowNames = '一二三四五六七八九';
    const from = colNames[move.fromCol] + rowNames[move.fromRow];
    const to = colNames[move.toCol] + rowNames[move.toRow];
    return name + from + action + to;
}
const PIECE_NAMES = {
    RED: { KING: '帅', ADVISOR: '仕', ELEPHANT: '相', ROOK: '车', KNIGHT: '马', CANNON: '炮', PAWN: '兵' },
    BLACK: { KING: '将', ADVISOR: '士', ELEPHANT: '象', ROOK: '车', KNIGHT: '马', CANNON: '砲', PAWN: '卒' }
};

// ============================================================
// 启动服务器
// ============================================================
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`🚀 中国象棋服务器已启动: http://localhost:${PORT}`);
    console.log('支持登录注册、聊天、认输、求和、复盘');
});
