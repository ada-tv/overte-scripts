// voting2.js
// Created by Ada <ada@thingvellir.net> 2026-11-15
// SPDX-License-Identifier: CC0-1.0
// Usage: ~~Server script on Empty entity~~
//        Run from voting2Interface.js, since the script server is still unstable
module.exports = (class {
	/** Widget color presets */
	COLORS = {
		base_bg: [0x40, 0x38, 0x49],
		base_fg: [0xee, 0xee, 0xee],
		button_bg: [0x60, 0x58, 0x68, 0xff].map(x => x / 255),
		button_fg: [0xee, 0xee, 0xee, 0xff].map(x => x / 255),
		button_bg_no: [0x82, 0x3d, 0x3d, 0xff].map(x => x / 255),
		button_bg_yes: [0x3a, 0x75, 0x3a, 0xff].map(x => x / 255),
	};

	/** @type {number} */
	TOPIC_WIDTH = 4;

	/** @type {number} */
	TOPIC_HEIGHT = 2;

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

    /** @type {Map<Uuid, string>} */
    optionButtons = new Map();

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

        for (const [i, option] of options.entries()) {
            const xIndex = i % buttonH;
            const yIndex = Math.floor(i / buttonH);

            const x = ((this.TOPIC_WIDTH - buttonWidth) / -2) + (buttonWidth * xIndex);
            const y = (this.BUTTON_HEIGHT + padding) * -yIndex;

            this.optionButtons.set(Entities.addEntity({
                type: "Empty",
                parentID: this.id,
                localPosition: [x, y - (this.BUTTON_HEIGHT / 2) - padding, 0],
                ignorePickIntersection: true,
                grab: { grabbable: false },
                script: Script.resolvePath("./button.js"),
                userData: JSON.stringify({
                    backgroundColor: this.COLORS.button_bg,
                    textColor: this.COLORS.button_fg,
                    dimensions: [buttonWidth - padding, this.BUTTON_HEIGHT, 0],
                    text: option,
                    lineHeight: 0.17,
                    localAnimation: true,
                }),
            }), option);
        }

		this.castVotes = new Map();
		this.canVote = true;

		Entities.editEntity(this.lbTopic, { text: `${this.topicText}` });
	}

	finishRound() {
        if (!this.canVote) { return; }

		this.canVote = false;

        /** @type {Map<string, number>} */
		let votes = new Map();

        for (const option of this.optionButtons.values()) {
            votes.set(option, 0);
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
     * @param {"yes"|"abstain"|"no"} state
	 */
	vote(voterID, voterName, state) {
		if (this.allowedVoters.size !== 0 && !this.allowedVoters.has(voterID)) { return; }
		if (!this.canVote) { return; }

		if (this.castVotes.has(voterID)) {
			let data = this.castVotes.get(voterID);
			data.state = state;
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
				backgroundColor: this.COLORS.base_bg,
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
	}

	unload() {
		Entities.deleteEntity(this.btFinishRound);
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

			const match = msg.message.match(/^voting-topic(?:\((.+)\))?: (.+)/i);

			if (match) {
				this.topicText = match[2];
				this.resetVotes(
                    match[1]?.split(";")?.map(x => x.trim()) ?? ["Yes", "Abstain", "No"]
                );
			}
		}
	};
})
