const config = {
  type: Phaser.CANVAS,
  parent: "apartmentalist-game",
  width: 1000,
  height: 750,
  scene: {
    preload: preload,
    create: create,
  },
};
const actionGroups = {
  visit: ["go", "travel", "walk", "visit"],
  inspect: ["inspect", "look", "search"],
  get: ["pick", "pickup", "take", "get", "clean"],
};

let currentScene, inventory, responseText, scenes, json, intruders;
let commonInteractions = [];
const stages = [
  "waking world",
  "dream investigations",
  "final answer!",
  "victory!",
  "game over",
];
let stage = 0;
let intruder = "";
let victoryText = "";
let failureText = "";

const customActions = {
  useBed: function (wakingText, sleepingText) {
    if (stage > 0) return sleepingText;

    stage = 1;
    intruder = randomItem(intruders);
    scenes.forEach((scene) => {
      scene.description = scene.nightDescription;
      if (intruder.scenes.includes(scene.id)) {
        scene.items.push(randomItem(scene.alteredItems));
      }
    });
    return wakingText;
  },
  useBoard: function (f, v) {
    if (stage == 0) return "";
    stage++;

    victoryText = v;
    failureText = f;

    return "You've looked around your flat for clues: who is the intruder?";
  },
  checkInventory: function (preText) {
    return preText + inventory.map((x) => x.name).join(", ");
  },
};

let responses = {
  entries: [],
};

class Travel {
  constructor(direction, id) {
    this.direction = direction;
    this.id = id;
  }
}

class Item {
  constructor(name, item) {
    this.name = name;
    this.altered = item.altered;
    this.sceneDescription = item.placed;
    this.description = item.inspect;
  }
}

class Interaction {
  constructor(name, action, response) {
    this.name = name;
    this.action = action;
    this.response = response;
  }
}

class Intruder {
  constructor(name, scenes) {
    this.name = name;
    this.scenes = scenes;
  }
}

class Scene {
  constructor(id, scene) {
    this.id = id;
    this.description = scene.dayDescription;
    this.nightDescription = scene.nightDescription;

    this.items = Object.keys(scene.items).map((item) => {
      return new Item(item, scene.items[item]);
    });
    this.alteredItems = this.items.filter((x) => x.altered);
    this.items = this.items.filter((x) => !x.altered);

    this.interactions = Object.keys(scene.interactions).flatMap((feature) => {
      return Object.keys(scene.interactions[feature]).map((action) => {
        return new Interaction(
          feature,
          action,
          scene.interactions[feature][action]
        );
      });
    });
    this.locations = Object.keys(scene.locations).map((location) => {
      return new Travel(location, scene.locations[location]);
    });
  }

  travelTo(commandElements) {
    for (const location of this.locations) {
      if (commandElements.includes(location.direction)) {
        currentScene = scenes.find((x) => x.id == location.id);
        return (
          "You set forth. Direction of travel: " + location.direction + "."
        );
      }
    }
    return "You can't travel in that direction!";
  }

  collect(commandElements) {
    for (const item of this.items) {
      if (commandElements.includes(item.name)) {
        inventory.push(item);
        this.items.splice(this.items.indexOf(item), 1);
        return "You pick up the " + item.name + ".";
      }
    }
    return "There's nothing with that name to collect!";
  }

  inspect(commandElements) {
    for (const item of this.items.concat(inventory)) {
      if (commandElements.includes(item.name)) {
        return "You inspect the " + item.name + ". " + item.description;
      }
    }
    return "There's nothing with that name to inspect!";
  }

  interact(commandElements) {
    for (const interaction of commonInteractions.concat(this.interactions)) {
      if (
        (!interaction.name || commandElements.includes(interaction.name)) &&
        actionGroupMatch(interaction.action, commandElements)
      ) {
        if (
          interaction.response instanceof Array &&
          customActions[interaction.response[0]]
        ) {
          return customActions[interaction.response[0]](
            ...interaction.response.slice(1)
          );
        } else {
          return interaction.response;
        }
      }
    }
    return null;
  }
}

// --- GAME LOAD ---
fetch("./contents.json")
  .then((res) => res.json())
  .then((roomJson) => (json = roomJson))
  .catch((e) => console.log(e))
  .finally(() => new Phaser.Game(config));

function preload() {
  commonInteractions = Object.keys(json.commands).map((command) => {
    return new Interaction(null, command, json.commands[command]);
  });
  scenes = Object.keys(json.scenes).map((place) => {
    return new Scene(place, json.scenes[place]);
  });
  intruders = Object.keys(json.intruders).map((intruder) => {
    return new Intruder(intruder, json.intruders[intruder]);
  });
  currentScene = scenes[0];
  inventory = [];
}

function create() {
  responseText = this.add.text(0, 0, "");
  responseText.setWordWrapWidth(config.width);

  refreshResponseHistory();
}

// --- HTML FORM FUNCTIONS ---

/**
 * Identify whether the current action is present, mapping actions to common synonyms where possible.
 *
 * @param {String} action A possible synonym for common actions.
 * @param {String[]} commands The set of instructions from the last user input.
 * @returns Whether the action is possible.
 */
function actionGroupMatch(action, commands) {
  if (commands.includes(action)) return true;

  const actionGroup = Object.values(actionGroups).find((x) =>
    x.includes(action)
  );
  return commandMatch(commands, actionGroup);
}

/**
 * Pass the latest form content to the game.
 */
function runCommand() {
  const newCommand = document
    .getElementById("command-entry")
    .value.trim()
    .toLowerCase();
  document.getElementById("command-entry").value = "";
  if (!newCommand || stage > 2) return;

  // Log response in command history.
  addResponse(newCommand);

  // Check final answer if applicable.
  if (stage == 2) {
    const correct = intruder.name.toLowerCase().includes(newCommand);
    stage = correct ? 3 : 4;
    addResponse(correct ? victoryText : failureText);
    document.getElementById("command-entry").disabled = true;
    return;
  }

  // Split command into possible tokens.
  const commands = newCommand.split(" ");
  let result = currentScene.interact(commands);
  if (result) {
    addResponse(result);
  } else if (commands.includes("help")) {
    addResponse(helpText);
  } else if (commandMatch(commands, actionGroups["visit"])) {
    addResponse(currentScene.travelTo(commands));
  } else if (commandMatch(commands, actionGroups["inspect"])) {
    addResponse(currentScene.inspect(commands));
  } else if (commandMatch(commands, actionGroups["get"])) {
    addResponse(currentScene.collect(commands));
  } else {
    addResponse(null);
  }
}

/**
 * Clear recent commands.
 */
function clearScreen() {
  responses.entries = [];
  refreshResponseHistory();
}

// --- HELPER FUNCTIONS ---

/**
 * Add a recent command or response to the display.
 *
 * @param {String} entry The last command or game feedback.
 */
function addResponse(entry) {
  if (!entry?.trim()) entry = "You can't do that here.";
  responses.entries.push(entry);
  refreshResponseHistory();
}

/**
 * Display recent commands and game feedback below current scene information.
 */
function refreshResponseHistory() {
  // Update status.
  let content = `Stage: ${stages[stage]}\n\nLocation: ${currentScene.id}\n\n---\n`;

  // Log recent commands.
  responses.entries.slice(-10).forEach((entry) => {
    content += entry + "\n";
  });

  if (stage < 2) {
    // Finish with current scene description / CTA.
    content += `---\n${currentScene.description}`;
    currentScene.items.forEach((item) => {
      content += " " + item.sceneDescription;
    });

    content += "\n---\nWhat would you like to do?";
  }

  responseText.text = content;
}

/**
 * Identify whether the player instruction contains a command variant from the provided array.
 *
 * @param {Array} playerCommands The player instructions, split by word tokens.
 * @param {Array} array The set of possible commands to match against.
 * @returns Whether any of the listed commands were recognised.
 */
function commandMatch(playerCommands, array) {
  if (!array) return false;

  let match = false;
  array.forEach((element) => {
    match |= playerCommands.includes(element);
  });

  return match;
}

/**
 * Return a random item from the provided array.
 *
 * @param {Array} array - The items to pick from.
 * @returns {*} An array item.
 */
function randomItem(array) {
  return array[Math.floor(Math.random() * array.length)];
}
