const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);
const path = require('path');

app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// 儲存所有玩家資訊
const players = new Map();

io.on('connection', (socket) => {
    console.log('新連線或重新連線:', socket.id);

    socket.on('join', (playerName) => {
        console.log(`玩家加入: ${playerName} (${socket.id})`);
        const initialRoom = 'lobby';
        socket.join(initialRoom);

        const player = {
            id: socket.id,
            name: playerName || '天文社社員',
            x: 1000, 
            y: 1000,
            anim: 'down',
            room: initialRoom 
        };
        
        players.set(socket.id, player);

        // 回傳該房間資訊給新玩家
        const playersInRoom = Array.from(players.values()).filter(p => p.room === initialRoom);
        socket.emit('currentRoomData', {
            roomId: initialRoom,
            players: playersInRoom
        });
        
        // 通知該房間其他人
        socket.to(initialRoom).emit('playerJoined', player);
    });

    socket.on('move', (data) => {
        const player = players.get(socket.id);
        if (player) {
            player.x = data.x;
            player.y = data.y;
            player.anim = data.anim;
            
            socket.to(player.room).emit('playerMoved', {
                id: socket.id,
                x: player.x,
                y: player.y,
                anim: player.anim
            });
        }
    });

    // **處理切換房間**
    socket.on('switchRoom', (targetRoom) => {
        const player = players.get(socket.id);
        
        // 修正：如果伺服器重啟過，找不到玩家，就通知前端重整
        if (!player) {
            console.log("錯誤：找不到玩家資料，可能伺服器已重啟");
            socket.emit('forceReload'); 
            return;
        }

        console.log(`玩家 ${player.name} 切換房間: ${player.room} -> ${targetRoom}`);

        const oldRoom = player.room;
        socket.leave(oldRoom);
        socket.to(oldRoom).emit('playerLeft', socket.id);

        player.room = targetRoom;
        socket.join(targetRoom);

        // 設定出生點
        if (targetRoom === 'lobby') {
            player.x = 250; // 回到大廳的位置 (傳送點外面)
            player.y = 250;
        } else if (targetRoom === 'room_r320') {
            player.x = 100; // 進入房間的位置
            player.y = 450;
        }

        const playersInNewRoom = Array.from(players.values()).filter(p => p.room === targetRoom);
        
        // 告訴玩家切換成功
        socket.emit('roomSwitched', {
            roomId: targetRoom,
            players: playersInNewRoom,
            newX: player.x,
            newY: player.y
        });

        socket.to(targetRoom).emit('playerJoined', player);
    });

    socket.on('chat', (message) => {
        const player = players.get(socket.id);
        if (player) {
            io.to(player.room).emit('chatMessage', {
                playerName: player.name,
                message: message,
                timestamp: Date.now()
            });
        }
    });

    socket.on('disconnect', () => {
        const player = players.get(socket.id);
        if (player) {
            console.log(`玩家離開: ${player.name}`);
            socket.to(player.room).emit('playerLeft', socket.id);
            players.delete(socket.id);
        }
    });
});

const PORT = 3000;
http.listen(PORT, () => {
    console.log(`天文社伺服器啟動中: http://localhost:${PORT}`);
});