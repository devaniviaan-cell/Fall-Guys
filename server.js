const express = require("express");
const http = require("http");
const path = require("path");
const crypto = require("crypto");
const { Server } = require("socket.io");

const app = express();

const server =
    http.createServer(app);

const io =
    new Server(server, {
        cors: {
            origin: "*"
        }
    });

const PORT =
    process.env.PORT || 3000;

app.use(
    express.static(
        path.join(__dirname)
    )
);

const rooms =
    new Map();

/* =========================================
   CREATE INVITE CODE
========================================= */

function generateCode() {

    const chars =
        "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    let code = "";

    for (
        let i = 0;
        i < 6;
        i++
    ) {

        code +=
            chars[
                crypto.randomInt(
                    0,
                    chars.length
                )
            ];

    }

    return code;

}

function uniqueCode() {

    let code;

    do {

        code =
            generateCode();

    } while (
        rooms.has(code)
    );

    return code;

}

/* =========================================
   CONNECTION
========================================= */

io.on(
    "connection",
    socket => {

        console.log(
            "Connected:",
            socket.id
        );

        /* =================================
           CREATE GAME
        ================================= */

        socket.on(
            "createGame",
            callback => {

                const code =
                    uniqueCode();

                const room = {

                    code,

                    players: {

                        white:
                            socket.id,

                        black:
                            null

                    },

                    gameStarted:
                        false

                };

                rooms.set(
                    code,
                    room
                );

                socket.join(
                    code
                );

                socket.data.room =
                    code;

                socket.data.color =
                    "white";

                callback({

                    success:
                        true,

                    code,

                    color:
                        "white"

                });

                console.log(
                    "Room created:",
                    code
                );

            }
        );

        /* =================================
           JOIN GAME
        ================================= */

        socket.on(
            "joinGame",
            (rawCode, callback) => {

                const code =
                    String(
                        rawCode || ""
                    )
                    .trim()
                    .toUpperCase();

                const room =
                    rooms.get(
                        code
                    );

                if (!room) {

                    callback({

                        success:
                            false,

                        error:
                            "Room not found."

                    });

                    return;

                }

                if (
                    room.players.black
                ) {

                    callback({

                        success:
                            false,

                        error:
                            "Room is full."

                    });

                    return;

                }

                room.players.black =
                    socket.id;

                room.gameStarted =
                    true;

                socket.join(
                    code
                );

                socket.data.room =
                    code;

                socket.data.color =
                    "black";

                callback({

                    success:
                        true,

                    code,

                    color:
                        "black"

                });

                io.to(code).emit(
                    "gameReady",
                    {

                        players:
                            room.players

                    }
                );

                console.log(
                    "Player joined:",
                    code
                );

            }
        );

        /* =================================
           PLAYER POSITION
        ================================= */

        socket.on(
            "makeMove",
            data => {

                const code =
                    socket.data.room;

                if (!code)
                    return;

                const room =
                    rooms.get(
                        code
                    );

                if (!room)
                    return;

                if (
                    !room.gameStarted
                )
                    return;

                /*
                 * We forward the player's
                 * current position to the
                 * other player.
                 */

                socket.to(code).emit(
                    "opponentMove",
                    data
                );

            }
        );

        /* =================================
           DISCONNECT
        ================================= */

        socket.on(
            "disconnect",
            () => {

                const code =
                    socket.data.room;

                if (!code)
                    return;

                const room =
                    rooms.get(
                        code
                    );

                if (!room)
                    return;

                if (
                    room.players.white ===
                    socket.id
                ) {

                    room.players.white =
                        null;

                }

                if (
                    room.players.black ===
                    socket.id
                ) {

                    room.players.black =
                        null;

                }

                io.to(code).emit(
                    "opponentDisconnected"
                );

                /*
                 * Keep room for a while so
                 * the remaining player
                 * doesn't immediately lose it.
                 */

                setTimeout(
                    () => {

                        const current =
                            rooms.get(
                                code
                            );

                        if (
                            current &&
                            !current.players.white &&
                            !current.players.black
                        ) {

                            rooms.delete(
                                code
                            );

                        }

                    },
                    60000
                );

            }
        );

    }
);

/* =========================================
   HEALTH
========================================= */

app.get(
    "/health",
    (req, res) => {

        res.json({

            online:
                true,

            rooms:
                rooms.size,

            players:
                io.engine.clientsCount

        });

    }
);

/* =========================================
   START
========================================= */

server.listen(
    PORT,
    () => {

        console.log("");
        console.log(
            "================================"
        );
        console.log(
            "       CHAOS RACE ONLINE"
        );
        console.log(
            "================================"
        );
        console.log(
            `http://localhost:${PORT}`
        );
        console.log("");

    }
);
