/**
 * Manages plots, sort of...
 * @returns Public APIs.
 */
const plotsManager = new function () {

    /**
     * Public methods.
     */
    let publicAPIs = {};

    /**
     * Number of milliseconds to wait after resizing.
     * @type {Number}
     */
    const waitTime = 200;

    let resizeTimeout;

    /**
     * Plot containers.
     */
    const canvases = [...document.getElementsByName("plot")];

    /**
     * Spinning loaders.
     */
    const loaders = [...document.getElementsByName("plot-loader")];

    /**
     * Button to toggle the controls panel.
     */
    const toggleControlsPanelButton = document.getElementById("toggle-controls-panel");

    /**
     * Controls panel.
     */
    const controlsPanel = document.getElementById("controls-panel");

    /**
     * Button to play and pause the simulation.
     */
    const playPauseButton = document.getElementById("play-pause");

    /**
     * Button to play the next frame of the simulation.
     */
    const nextFrameButton = document.getElementById("next-frame");

    /**
     * Relativistic toggle button.
     */
    const relativisticToggle = document.getElementById("relativistic-toggle");


    /**
     * True fi the control panel is visible, false otherwise.
     */
    let controlsPanelVisible = true;

    /**
     * Speed of light.
     */
    let speedOfLight = 600;

    /**
     * Size of the field cell.
     */
    let cellSize = 30;

    /**
     * Filed intensity multiplier.
     */
    let fieldMagnitude = 1;

    /**
     * Plots.
     */
    let plots = new Map();

    // Creates the plots.
    publicAPIs.createPlots = function () {
        // Creates the electromagnetic wave plot
        plots.set(
            'wave',
            new wavePlot("wave", {
                speedOfLight: speedOfLight,
                cellSize: cellSize,
                fieldMagnitude: fieldMagnitude,
                plotContainer: document.getElementById("plot-container")
            })
        );
    }

    /**
     * Updates the plots.
     */
    publicAPIs.update = function () {
        updateInputBoxes();

        // Updates the electromagnetic wave plot
        plots.get('wave').update({
            speedOfLight: speedOfLight,
            cellSize: cellSize,
            fieldMagnitude: fieldMagnitude
        });
    }

    // On window resize
    window.onresize = () => {
        changePlots();
    }

    // Sets the loading mode
    function setLoadingStyle(isLoading) {
        if (isLoading) {
            canvases.forEach((canvas) => {
                // Hides the canvases
                canvas.style.opacity = 0;
                canvas.style.visibility = "hidden";
            });

            loaders.forEach(loader => {
                // Displays the loader while waiting
                loader.style.opacity = 1;
                loader.style.visibility = "visible";
                loader.style.animationPlayState = "running";
            });
        } else {
            canvases.forEach((canvas, i) => {
                // Displays the canvases
                canvas.style.opacity = 1;
                canvas.style.visibility = "visible";
            });

            loaders.forEach(loader => {
                // Hides the loader
                loader.style.opacity = 0;
                loader.style.visibility = "hidden";
                loader.style.animationPlayState = "paused";
            });
        }
    }

    /*_______________________________________
    |   Inputs for the plots
    */

    /**
     * Ids of input boxes for the plots.
     */
    let inputIds = [
        'speed-of-light', 'cell-size', 'field-magnitude'
    ];

    /**
     * Input boxes for the plots.
     */
    let plotInputs = new Map();

    // Creates the input map
    inputIds.forEach((id) => {
        plotInputs.set(id, document.getElementById(id));
    });

    // Sets listeners for input boxes
    plotInputs.forEach((input) => {
        input.onkeyup = (e) => {
            if (e.code === "Enter" && !e.ctrlKey) {
                changePlots();
            }
        }

        input.onchange = () => {
            changePlots();
        }
    });

    // Updates the parameters when ctrl+Enter is pressed
    document.onkeyup = (e) => {
        if (e.ctrlKey && e.code === "Enter") {
            changePlots();
        }
    }

    /**
     * Updates the input boxes and the respective variables.
     */
    function updateInputBoxes() {
        speedOfLight = getInputNumber(plotInputs, 'speed-of-light', speedOfLight, 50, Infinity);
        cellSize = getInputNumber(plotInputs, 'cell-size', cellSize, 5, 1000);
        fieldMagnitude = getInputNumber(plotInputs, 'field-magnitude', fieldMagnitude, 0, 100);
    }

    /**
     * Update plot when input boxes change.
     */
    function changePlots() {
        // Nothing to change while the page is loading
        if (plots.size === 0) return;

        plots.forEach(plot => {
            // Pauses the animation
            plot.pauseAnimation();
            // Clears the canvas
            plot.clearPlot();
        });

        clearTimeout(resizeTimeout);
        resizeTimeout = setTimeout(() => {
            setLoadingStyle(false);

            publicAPIs.update();
            // The simulation starts again after a change
            updatePlayPause();
        }, waitTime);
    }

    /*_______________________________________
    |   Buttons and key listeners
    */

    // On key down
    document.addEventListener('keydown', (e) => {
        // Not while writing in a box, and not with a shortcut of the browser
        if (e.target.tagName === "INPUT" || e.ctrlKey || e.metaKey) return;

        switch (e.code) {
            case "KeyP":
                playPauseButton.click();
                break;
            case "KeyN":
                // Plays the next frame
                plots.forEach(plot => {
                    plot.nextFrame();
                })
                break;
            case "KeyR":
                toggleRelativistic();
                break;
        }
    });

    // Moves the controls panel: when it's hidden only the button is left, all inside the window
    const placeControlsPanel = () => {
        const button = toggleControlsPanelButton.getBoundingClientRect();
        // From the center, which stays the same while the button turns
        const buttonLeft = (button.left + button.right - toggleControlsPanelButton.offsetWidth) / 2
            - controlsPanel.getBoundingClientRect().left;

        controlsPanel.style.transform = "translate(" + (controlsPanelVisible ? 0 : 8 - buttonLeft) + "px, 0px)";
        // Rotates the collapse symbol
        toggleControlsPanelButton.style.transform = controlsPanelVisible ? "rotate(0)" : "rotate(180deg)";
    }
    addEventListener("resize", placeControlsPanel);

    // Displays and hide the controls panel
    toggleControlsPanelButton.onclick = () => {
        controlsPanelVisible = !controlsPanelVisible;
        placeControlsPanel();
        toggleControlsPanelButton.title = controlsPanelVisible ? "Hide the controls" : "Show the controls";
        toggleControlsPanelButton.setAttribute("aria-label", toggleControlsPanelButton.title);
        toggleControlsPanelButton.setAttribute("aria-expanded", controlsPanelVisible);
    }

    // On theme change
    window.addEventListener("themechange", () => {
        plots.forEach(plot => plot.drawPlot());
    });

    // Listener for bottle to toggle between the relativistic model and the non relativistic one
    relativisticToggle.onclick = () => {
        toggleRelativistic();
    }

    /**
     * Toggles between the relativistic model for the simulation and the non relativistic one
     */
    function toggleRelativistic() {
        plots.get('wave').toggleRelativistic();
        relativisticToggle.setAttribute("aria-pressed", plots.get('wave').isRelativistic());
    }

    // Plays and pauses the simulation
    playPauseButton.onclick = () => {
        plots.forEach(plot => {
            plot.toggleAnimation();
        })
        updatePlayPause();
    }

    /**
     * Turns the pause button into play and viceversa.
     */
    function updatePlayPause() {
        const isRunning = plots.get('wave').isRunning();
        playPauseButton.innerHTML = isRunning ? "pause" : "play_arrow";
        playPauseButton.title = isRunning ? "Pause (P)" : "Play (P)";
        playPauseButton.setAttribute("aria-label", isRunning ? "Pause" : "Play");
    }

    // Advances the simulation to the next frame
    nextFrameButton.onclick = () => {
        plots.get('wave').nextFrame();
    }

    /**
     * Converts the input value to float and sets the input box value.
     * @param {*} id Id of the input box. 
     * @param {Number} oldValue Value to keep if what is written isn't a number.
     * @param {Number} min Minimum value.
     * @param {Number} max Maximum value.
     * @returns Returns the float value of the input box.
     */
    const getInputNumber = (inputsMap, id, oldValue, min, max) => {
        let newValue = parseFloat(inputsMap.get(id).value);
        newValue = isNaN(newValue) ? oldValue : constrain(newValue, min, max);
        inputsMap.get(id).value = newValue;
        return newValue;
    }

    return publicAPIs;
}