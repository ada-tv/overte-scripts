// voting2.js
// Created by Ada <ada@thingvellir.net> 2026-11-15
// SPDX-License-Identifier: CC0-1.0
// Usage: ~~Server script on Empty entity~~
//        Run from voting2Interface.js, since the script server is still unstable
const { ColorF } = require("utilMath");

module.exports = (class {
    /** Widget color presets */
    COLORS = {
        base_bg: [0x40, 0x38, 0x49],
        base_fg: [0xee, 0xee, 0xee],
        button_bg: [0x60, 0x58, 0x68, 0xff].map(x => x / 255),
        button_fg: [0xee, 0xee, 0xee, 0xff].map(x => x / 255),
        yes_bg: new ColorF(0.2, 0.5, 0.2),
        abstain_bg: new ColorF(0.2, 0.2, 0.5),
        no_bg: new ColorF(0.5, 0.2, 0.2),
    };

    DEFAULT_OPTIONS = ["Yes", "Abstain", "No"];

    /** @type {number} */
    TOPIC_WIDTH = 4;

    /** @type {number} */
    TOPIC_HEIGHT = 4;

    /** @type {number} */
    BUTTON_HEIGHT = 0.4;

    /**
     * The session ID of the "voting manager" avatar.
     * @type {Uuid?}
     */
    managerID = null;

    /**
     * The root entity's (this) UUID.
     * @type {Uuid}
     */
    id;

    /**
     * Avatar IDs that are allowed to vote. An empty set means "anyone".
     * @type {Set<Uuid>}
     */
    allowedVoters = new Set();

    castVotes = new Map();
    canVote = false;

    /** @type {Uuid} */
    lbTopic;
    /** @type {string} */
    topicText;

    /** @type {Uuid} */
    btFinishRound;

    /** @type {Uuid} */
    cbAnonymous;
    /** @type {boolean} */
    anonymousVoting = true;

    /** @type {Map<Uuid, {name: string, color: ColorF}>} */
    optionButtons = new Map();

    /**
     * @param {number} i
     * @returns {ColorF}
     */
    optionColor(i) {
        const PHI = (1 + Math.sqrt(5)) / 2;
        const theta = (i * PHI) - Math.floor(i * PHI);
        const color = ColorF.oklch(0.5, 0.13, theta * Math.PI * 2);
        color.red = Math.max(0, color.red);
        color.green = Math.max(0, color.green);
        color.blue = Math.max(0, color.blue);
        color.alpha = Math.max(0, color.alpha);
        return color.toSRGB();
    }

    /** @param {Array<string>} options */
    resetVotes(options) {
        for (const { label } of this.castVotes.values()) {
            Entities.deleteEntity(label);
        }

        for (const button of this.optionButtons.keys()) {
            Entities.deleteEntity(button);
        }

        this.optionButtons.clear();

        const padding = 0.05;
        let buttonH = Math.min(3, options.length);
        let buttonWidth = (this.TOPIC_WIDTH / buttonH);

        const defaultColors = [this.COLORS.yes_bg, this.COLORS.abstain_bg, this.COLORS.no_bg];
        const isDefault = Object.is(options, this.DEFAULT_OPTIONS);

        for (const [i, option] of options.entries()) {
            const xIndex = i % buttonH;
            const yIndex = Math.floor(i / buttonH);

            const x = ((this.TOPIC_WIDTH - buttonWidth) / -2) + (buttonWidth * xIndex);
            const y = (this.BUTTON_HEIGHT + padding) * -yIndex;
            const color = isDefault ? defaultColors[i] : this.optionColor(i);

            this.optionButtons.set(Entities.addEntity({
                type: "Empty",
                fadeInMode: "disabled",
                fadeOutMode: "disabled",
                parentID: this.id,
                localPosition: [x, y - (this.BUTTON_HEIGHT / 2) - padding, 0],
                ignorePickIntersection: true,
                grab: { grabbable: false },
                script: Script.resolvePath("./button.js"),
                userData: JSON.stringify({
                    backgroundColor: [color.r, color.g, color.b, color.a],
                    textColor: this.COLORS.button_fg,
                    dimensions: [buttonWidth - padding, this.BUTTON_HEIGHT, 0],
                    text: option,
                    lineHeight: 0.17,
                    localAnimation: true,
                }),
            }), {
                name: option,
                color,
            });
        }

        Messages.sendMessage("WorldUI", JSON.stringify({
            source_id: this.id,
            target_id: this.cbAnonymous,
            set_properties: { disabled: true },
        }));

        this.castVotes = new Map();
        this.canVote = true;

        Entities.editEntity(this.lbTopic, { text: `${this.topicText}` });
    }

    finishRound() {
        if (!this.canVote) { return; }

        this.canVote = false;

        Messages.sendMessage("WorldUI", JSON.stringify({
            source_id: this.id,
            target_id: this.cbAnonymous,
            set_properties: { disabled: false },
        }));

        /** @type {Map<string, number>} */
        let votes = new Map();

        for (const { name } of this.optionButtons.values()) {
            votes.set(name, 0);
        }

        for (const { state } of this.castVotes.values()) {
            votes.set(state, votes.get(state) + 1);
        }

        let strings = [];

        for (const [option, count] of votes) {
            strings.push(`${option}: ${count}`);
        }

        Entities.editEntity(this.lbTopic, {
            text: `${this.topicText}\n\n${strings.join("  ")}`,
        });
    }

    /**
     * @param {Uuid} voterID
     * @param {string} voterName
     * @param {{name: string, color: ColorF}} option
     */
    vote(voterID, voterName, option) {
        if (this.allowedVoters.size !== 0 && !this.allowedVoters.has(voterID)) { return; }
        if (!this.canVote) { return; }

        const state = option.name;
        // can't use toColor8 for some reason
        const color = (
            this.anonymousVoting ?
                this.COLORS.base_bg :
                [option.color.r, option.color.g, option.color.b].map(x => x * 255)
        );

        if (this.castVotes.has(voterID)) {
            let data = this.castVotes.get(voterID);
            data.state = state;

            Entities.editEntity(data.label, { backgroundColor: color });
        } else {
            let data = {
                voterName,
                state,
            };

            const padding = 0.05;
            const width = 1.5 - (padding * 2);
            const height = (this.TOPIC_HEIGHT / 6) - (padding * 2);

            const yIndex = this.castVotes.size % 6;
            const xIndex = Math.floor(this.castVotes.size / 6);

            const x = (this.TOPIC_WIDTH / 2) + (width / 2) + padding + ((width + padding) * xIndex);
            const y = (this.TOPIC_HEIGHT - (height / 2)) - ((height + padding) * yIndex);

            data.label = Entities.addEntity({
                type: "Text",
                fadeInMode: "disabled",
                fadeOutMode: "disabled",
                parentID: this.id,
                grab: { grabbable: false },
                localDimensions: [width, height, 0],
                localPosition: [x, y, 0],
                backgroundColor: color,
                textColor: this.COLORS.base_fg,
                textAlpha: 0.99,
                text: voterName,
                unlit: true,
                verticalAlignment: "center",
                horizontalAlignment: "center",
                collisionless: true,
                leftMargin: 0.02,
            });

            this.castVotes.set(voterID, data);
        }
    }

    preload(id) {
        this.id = id;

        Messages.subscribe("WorldUI");
        Messages.messageReceived.connect(this.#messageCallback);

        this.lbTopic = Entities.addEntity({
            type: "Text",
            fadeInMode: "disabled",
            fadeOutMode: "disabled",
            parentID: this.id,
            localPosition: [0.0, this.TOPIC_HEIGHT / 2, 0.0],
            localDimensions: [this.TOPIC_WIDTH, this.TOPIC_HEIGHT, 0.0],
            grab: { grabbable: false },
            backgroundColor: this.COLORS.base_bg,
            textColor: this.COLORS.base_fg,
            textAlpha: 0.99,
            text: `Instructions:\n\nSend "Voting-Topic: <topic>" in chat to set a new topic.\n\nUse "Voting-Topic(option a;option b;etc): <topic>" for custom options.\n\nPress the "Finish round" button to lock in the final votes.`,
            leftMargin: 0.05,
            rightMargin: 0.05,
            topMargin: 0.05,
            rightMargin: 0.05,
            lineHeight: 0.17,
            unlit: true,
            collisionless: true,
        });

        this.btFinishRound = Entities.addEntity({
            type: "Empty",
            fadeInMode: "disabled",
            fadeOutMode: "disabled",
            parentID: this.id,
            localPosition: [-(this.TOPIC_WIDTH - 1) / 2, this.TOPIC_HEIGHT + 0.15, 0.0],
            ignorePickIntersection: true,
            grab: { grabbable: false },
            script: Script.resolvePath("./button.js"),
            userData: JSON.stringify({
                backgroundColor: this.COLORS.button_bg,
                textColor: this.COLORS.button_fg,
                dimensions: [1, 0.15, 0],
                text: "Finish round",
                lineHeight: 0.12,
            }),
        });

        this.cbAnonymous = Entities.addEntity({
            type: "Empty",
            fadeInMode: "disabled",
            fadeOutMode: "disabled",
            parentID: this.id,
            localPosition: [(this.TOPIC_WIDTH / 2) + 0.1, this.TOPIC_HEIGHT + 0.1, 0.0],
            ignorePickIntersection: true,
            grab: { grabbable: false },
            script: Script.resolvePath("./checkbox.js"),
            userData: JSON.stringify({
                checked: this.anonymousVoting,
                text: "Anonymous Voting",
                width: 1,
            }),
        });
    }

    unload() {
        Entities.deleteEntity(this.btFinishRound);
        Entities.deleteEntity(this.cbAnonymous);
        Entities.deleteEntity(this.lbTopic);

        for (const button of this.optionButtons.keys()) {
            Entities.deleteEntity(button);
        }

        for (const { label } of this.castVotes.values()) {
            Entities.deleteEntity(label);
        }

        Messages.messageReceived.disconnect(this.#messageCallback);
    }

    uiMsg(msg, sender) {
        if (msg.source_id === this.id) { return; }

        if (
            msg.target_id === this.cbAnonymous &&
            msg.set_properties?.checked !== undefined
        ) {
            if (sender === this.managerID) {
                this.anonymousVoting = msg.set_properties.checked;
            } else {
                Messages.sendMessage("WorldUI", JSON.stringify({
                    source_id: this.id,
                    target_id: this.cbAnonymous,
                    set_properties: { checked: this.anonymousVoting },
                }));
            }
        }

        if (sender === this.managerID && msg.target_id === this.btFinishRound && msg.click) {
            this.finishRound();
        }

        const avatar = AvatarManager.getAvatar(sender);
        const name = avatar.sessionDisplayName ? avatar.sessionDisplayName : avatar.displayName;
        const option = this.optionButtons.get(msg.target_id);

        if (option && msg.click) {
            this.vote(sender, name, option);
        }
    }

    #messageCallback = (channel, rawMsg, sender, _local) => {
        if (channel === "WorldUI") {
            this.uiMsg(JSON.parse(rawMsg), sender);
        } else if (channel === "chat" && sender === this.managerID && !this.canVote) {
            const msg = JSON.parse(rawMsg);

            if (msg.action !== "send_chat_message") { return; }

            const match = msg.message.match(/^voting-topic(?:\((.+)\))?: (.+)/is);

            if (match) {
                this.topicText = match[2];
                this.resetVotes(
                    match[1]?.split(";")?.map(x => x.trim()) ?? this.DEFAULT_OPTIONS
                );
            }
        }
    };
})
