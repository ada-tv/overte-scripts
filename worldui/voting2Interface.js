// voting2Interface.js
// Created by Ada <ada@thingvellir.net> 2026-11-15
// SPDX-License-Identifier: CC0-1.0
"use strict";
const ContextMenu = require("../contextMenuApi.js");
const System = require("./voting2.js");

ContextMenu.registerActionSet("voting2", [
    {
        text: "Add to voting",
        textColor: [255, 240, 0],
        localClickFunc: "voting2.addAvatar",
    },
    {
        text: "Remove from voting",
        textColor: [255, 64, 0],
        localClickFunc: "voting2.removeAvtar",
    },
], ContextMenu.AVATAR_SET);

const entity = Entities.addEntity({
	type: "Empty",
	position: Vec3.sum(MyAvatar.position, Vec3.multiplyQbyV(MyAvatar.orientation, [0, 0, -2])),
	rotation: MyAvatar.orientation,
	grab: { grabbable: false },
	ignorePickIntersection: true,
});

const state = new System();
state.managerID = MyAvatar.sessionUUID;
state.preload(entity);
state.allowedVoters.add(MyAvatar.sessionUUID);

Messages.messageReceived.connect((channel, rawMsg, _senderID, localOnly) => {
    if (channel !== ContextMenu.CLICK_FUNC_CHANNEL || !localOnly) { return; }

    const msg = JSON.parse(rawMsg);

    if (msg.func === "voting2.addAvatar") {
        state.allowedVoters.add(msg.targetID);
    } else if (msg.func === "voting2.removeAvatar") {
        state.allowedVoters.delete(msg.targetID);
    }
});

Script.scriptEnding.connect(() => {
	state.unload(entity);
	Entities.deleteEntity(entity);
});
