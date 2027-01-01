/**
 * Plot of electromagnetic wave.
 * @param {Number} id Id of the signal plot.
 * @param {*} options Options for the simulation.
 * @returns Public APIs.
 */
let wavePlot = function (id, options = {
    speedOfLight: 600,
    cellSize: 30,
    fieldMagnitude: 1,
    plotContainer: document.getElementById("plot-container")
}) {

    /**
     * Public methods.
     */
    let publicAPIs = {};

    /*_______________________________________
    |   Constants
    */

    const TWO_PI = Math.PI * 2;
    const HUE_STEPS = 64;
    const COLOR_STEPS = 16;

    /*_______________________________________
    |   Resizing variables
    */

    /**
     * Width of the plot.
     */
    let width;

    /**
     * Height of the plot.
     */
    let height;

    /**
     * Size of a field cell.
     */
    let cellSize = options.cellSize;

    /*_______________________________________
    |   General variables
    */

    /**
     * True if the simulation is running, false otherwise.
     */
    let running = true;

    /**
     * True if left mouse button is down, false otherwise.
     */
    let mouseDown = false;

    /*_______________________________________
    |   HTML elements
    */

    /**
     * Parent div.
     */
    let plotContainer = options.plotContainer;

    /*_______________________________________
    |   Simulation variables
    */

    /**
     * Speed of light.
     */
    let c = options.speedOfLight;

    /**
     * True if it is a truly relativistic simulation, false otherwise.
     */
    let relativistic = true;

    /**
     * Horizontal and vertical size of the cells grid.
     */
    let gridSize = { x: 0, y: 0 };

    /**
     * Matrix of cell center coordinates and intensity histories.
     */
    let cellData = [];

    /**
     * Mouse position.
     */
    let mouse = { x: 0, y: 0 };

    /**
     * Position of the charged particle.
     */
    let charge = { x: 0, y: 0 };

    /**
     * Velocity of the charged particle.
     */
    let velocity = { x: 0, y: 0 };

    /**
     * Number of frames over which acceleration and intensity are averaged.
     */
    let avgTime = 10;

    /**
     * Ring buffer of previous velocities of the charged particle.
     */
    let velX = new Float32Array(avgTime);
    let velY = new Float32Array(avgTime);
    let velHead = 0;

    /**
     * Current acceleration of the charged particle.
     */
    let acceleration = { x: 0, y: 0 };

    /**
     * Structure-of-arrays ring buffer of previous charge positions and accelerations.
     */
    let evX = new Float32Array(0);
    let evY = new Float32Array(0);
    let evAx = new Float32Array(0);
    let evAy = new Float32Array(0);
    let eventHead = 0;

    /**
     * Precomputed squared light-cone shell bounds for each lag k.
     */
    let rMinSq = new Float32Array(0);
    let rMaxSq = new Float32Array(0);

    /**
     * Max number of stored accelerations and positions of the charged particle.
     */
    let eventsSize = 0;

    /**
     * Field intensity multiplier.
     */
    let fieldMagnitude = options.fieldMagnitude;

    /*_______________________________________
    |   Color lookup table
    */

    /**
     * Precomputed HSL color strings indexed by quantized (intensityChange, colorFactor).
     */
    let colorLUT = new Array(HUE_STEPS * COLOR_STEPS);

    /**
     * Theme for which the current color LUT was built.
     */
    let lutIsLight = null;

    /**
     * Rebuilds the quantized color lookup table for the active theme.
     * @param {Boolean} light True for light theme, false for dark theme.
     */
    function rebuildColorLUT(light) {
        lutIsLight = light;
        for (let h = 0; h < HUE_STEPS; h++) {
            const ic = h / (HUE_STEPS - 1);
            const hue = Math.round(-20 + (1 - ic) * 300);
            const rowOffset = h * COLOR_STEPS;
            for (let cIdx = 0; cIdx < COLOR_STEPS; cIdx++) {
                const cf = cIdx / (COLOR_STEPS - 1);
                const sat = Math.round(20 + 80 * cf);
                const lig = Math.round(light ? 70 - 40 * cf : 30 + 60 * cf);
                colorLUT[rowOffset + cIdx] = "hsl(" + hue + "," + sat + "%," + lig + "%)";
            }
        }
    }

    rebuildColorLUT(document.documentElement.dataset.theme === "light");

    window.addEventListener("themechange", () => {
        rebuildColorLUT(document.documentElement.dataset.theme === "light");
    });

    /*_______________________________________
    |   Plot update
    */

    /**
     * Updates the plot.
     * @param {*} options Options for the simulation.
     */
    publicAPIs.update = function (options = { speedOfLight: c, cellSize: cellSize, fieldMagnitude: fieldMagnitude }) {
        // Updates the simulation parameters
        c = options.speedOfLight;
        cellSize = parseInt(options.cellSize);
        fieldMagnitude = parseFloat(options.fieldMagnitude);

        // Resizes the canvas
        publicAPIs.resizeCanvas();

        // Pauses the simulation
        publicAPIs.pauseAnimation();

        // Updates the charge initial position
        charge.x = Math.round(width / 2);
        charge.y = Math.round(height / 2);

        // Sets the maximum number of stored events
        eventsSize = Math.ceil(Math.sqrt(width * width + height * height) / c * 60) + 10;

        // Precomputes squared light-cone shell bounds for each frame lag
        rMinSq = new Float32Array(eventsSize);
        rMaxSq = new Float32Array(eventsSize);
        const cPerFrame = c / 60;
        for (let k = 0; k < eventsSize; k++) {
            const r = cPerFrame * k;
            const minR = r - cellSize;
            const maxR = r + cellSize;
            rMinSq[k] = minR > 0 ? minR * minR : -1;
            rMaxSq[k] = maxR * maxR;
        }

        // Calculates the cell center coordinates
        resetCells();

        // Clears the velocity ring buffer
        velX.fill(0);
        velY.fill(0);
        velHead = 0;

        // Initializes the acceleration events SoA ring buffer
        evX = new Float32Array(eventsSize);
        evY = new Float32Array(eventsSize);
        evAx = new Float32Array(eventsSize);
        evAy = new Float32Array(eventsSize);
        evX.fill(charge.x);
        evY.fill(charge.y);
        eventHead = 0;

        // Restarts the simulation
        publicAPIs.playAnimation();
    }

    /**
     * Resets cells positions and data, calculates cell centers.
     */
    function resetCells() {
        cellData = [];
        for (let i = 0; i < gridSize.x; i++) {
            cellData[i] = [];
            for (let j = 0; j < gridSize.y; j++) {
                cellData[i][j] = {
                    x: i * cellSize + .5 * cellSize,
                    y: j * cellSize + .5 * cellSize,
                    intensity: new Float32Array(avgTime),
                    intensityIndex: 0,
                    maxIntensity: 0,
                    previousEventIndex: -1
                };
            }
        }
    }

    /*_______________________________________
    |   Canvas and listeners
    */

    const plot = new plotStructure(id, { alpha: false });
    const ctx = plot.getCtx();

    // Canvas listeners

    // On mouse down, or finger on the screen
    plotContainer.onpointerdown = (e) => {
        if (e.button == 0) {
            mouseDown = true;
            storePosition(e);
            plotContainer.setPointerCapture(e.pointerId);
        }
    }

    // On mouse or finger up
    plotContainer.onpointerup = plotContainer.onpointercancel = () => {
        mouseDown = false;
    }

    // On mouse or finger move
    plotContainer.onpointermove = (e) => {
        storePosition(e);
    }

    /**
     * Stores the position of the mouse, or of the finger.
     * @param {*} e Event
     */
    const storePosition = (e) => {
        if (!e.isPrimary) return;

        mouse.x = e.clientX * dpi;
        mouse.y = e.clientY * dpi;
    }

    /**
     * Resizes the canvas to fill the HTML canvas element.
     */
    publicAPIs.resizeCanvas = () => {
        plot.resizeCanvas();

        // Gets width and height from the plot structure
        width = plot.getWidth();
        height = plot.getHeight();

        // Calculates the numbers of cells on the x and y axes
        gridSize.x = Math.ceil(width / cellSize);
        gridSize.y = Math.ceil(height / cellSize);

        charge.x = Math.round(width / 2);
        charge.y = Math.round(height / 2);
    }

    /**
     * Toggles between the relativistic model and the non relativistic one.
     */
    publicAPIs.toggleRelativistic = () => {
        relativistic = !relativistic;
        // Resets the cell data
        resetCells();
    }

    /**
     * Toggles the simulation on and off.
     */
    publicAPIs.toggleAnimation = () => {
        running = !running;
        if (running) {
            // Starts the animation
            animate();
        }
    }

    /**
     * Pauses the simulation.
     */
    publicAPIs.pauseAnimation = () => {
        running = false;
    }

    /**
     * Starts the simulation.
     */
    publicAPIs.playAnimation = () => {
        running = true;
        // Starts the animation
        animate();
    }

    /**
     * A (probably poor) implementation of the pause-able loop.
     * @returns Early return if not playing.
     */
    function animate() {
        if (!running) {
            return;
        }

        // Updates the physics simulation
        updatePhysics();

        try {
            // Draws what has to be drawn
            publicAPIs.drawPlot();
        } catch (error) {
            enableRefresh();
            console.log(error);
            publicAPIs.pauseAnimation();
        }
        // Keeps executing this function
        requestAnimationFrame(animate);
    }

    /**
     * If the simulation isn't running, it renders the next frame.
     */
    publicAPIs.nextFrame = () => {
        if (!running) {
            // Updates the physics simulation
            updatePhysics();

            try {
                // Draws what has to be drawn
                publicAPIs.drawPlot();
            } catch (error) {
                enableRefresh();
                console.log(error);
                publicAPIs.pauseAnimation();
            }
        }
    }

    /**
     * Enables the page refresh and displays the refresh button.
     */
    function enableRefresh() {
        const refreshContainer = document.getElementById("refresh-page-container");
        refreshContainer.style.visibility = "visible";
        refreshContainer.style.opacity = 1;

        refreshContainer.onclick = () => {
            window.location.reload();
        }
    }

    /*_______________________________________
    |   Simulation
    */

    /**
     * Updates the physics simulation.
     */
    function updatePhysics() {
        // Updates the velocity based on mouse/touch position
        if (mouseDown) {
            velocity.x = mouse.x - charge.x;
            velocity.y = mouse.y - charge.y;
        } else {
            velocity.x = Math.abs(velocity.x) > .5 ? .95 * velocity.x : 0;
            velocity.y = Math.abs(velocity.y) > .5 ? .95 * velocity.y : 0;
        }

        // Limits the velocity to 99% of the speed of light
        limitSpeed(.99 * c);

        // Stores current velocity in the ring buffer
        velHead = (velHead + 1) % avgTime;
        velX[velHead] = velocity.x;
        velY[velHead] = velocity.y;
        const oldestVel = (velHead + 1) % avgTime;

        // Calculates acceleration
        acceleration.x = (velX[velHead] - velX[oldestVel]) / (avgTime - 1);
        acceleration.y = (velY[velHead] - velY[oldestVel]) / (avgTime - 1);

        // Changes particle position
        charge.x += .05 * velocity.x;
        charge.y += .05 * velocity.y;

        // Stores current position and acceleration in the SoA ring buffer
        eventHead = (eventHead + 1) % eventsSize;
        evX[eventHead] = charge.x;
        evY[eventHead] = charge.y;
        evAx[eventHead] = acceleration.x;
        evAy[eventHead] = acceleration.y;
    }

    /**
     * Limits the current speed.
     * @param {Number} maxVelocity Maximum speed.
     */
    const limitSpeed = (maxVelocity) => {
        // Calculates the velocity vector magnitude
        const velocityMagnitude = velocity.x * velocity.x + velocity.y * velocity.y;
        if (velocityMagnitude > maxVelocity * maxVelocity) {
            // Normalizes the velocity vector and multiplies by maximum value
            const scale = maxVelocity / Math.sqrt(velocityMagnitude);
            velocity.x *= scale;
            velocity.y *= scale;
        }
    }

    /*_______________________________________
    |   Rendering
    */

    /**
     * Updates a cell's intensity history and draws its field dot if visible.
     * @param {*} fieldCell Cell data object.
     * @param {Number} dx Horizontal displacement from retarded charge position to cell.
     * @param {Number} dy Vertical displacement from retarded charge position to cell.
     * @param {Number} distSq Squared distance from retarded charge position to cell.
     * @param {Number} ax Retarded horizontal acceleration.
     * @param {Number} ay Retarded vertical acceleration.
     */
    function drawField(fieldCell, dx, dy, distSq, ax, ay) {
        // Exact cross-product identity: |sin(theta_d - theta_a)| * |a| / |d| = |dx * ay - dy * ax| / distSq
        const fieldIntensity = (ax !== 0 || ay !== 0) && distSq > 1e-6
            ? fieldMagnitude * Math.abs(dx * ay - dy * ax) / distSq
            : 0;

        // Circular buffer update with O(1) amortized running maximum
        const hist = fieldCell.intensity;
        const idx = fieldCell.intensityIndex;
        const evicted = hist[idx];
        hist[idx] = fieldIntensity;
        const nextIdx = (idx + 1) % avgTime;
        fieldCell.intensityIndex = nextIdx;
        const oldestIntensity = hist[nextIdx];

        if (fieldIntensity >= fieldCell.maxIntensity) {
            fieldCell.maxIntensity = fieldIntensity;
        } else if (evicted >= fieldCell.maxIntensity) {
            let maxVal = 0;
            for (let h = 0; h < avgTime; h++) {
                if (hist[h] > maxVal) maxVal = hist[h];
            }
            fieldCell.maxIntensity = maxVal;
        }

        // Sets the cell field dot radius and skips dots too small to be visible
        let radius = 40 * fieldIntensity;
        if (radius < 0.1) return;
        radius = radius > 20 ? cellSize : (radius > 5 ? Math.round(radius) : radius);

        // Computes normalized intensity change, guarding 0 / 0
        let intensityChange = fieldCell.maxIntensity > 0
            ? Math.abs(fieldIntensity - oldestIntensity) / fieldCell.maxIntensity
            : 0;
        if (intensityChange > 1) intensityChange = 1;

        // Looks up precomputed HSL color string
        const colorFactor = fieldIntensity > 1 ? 1 : fieldIntensity;
        const hueBin = Math.round(intensityChange * (HUE_STEPS - 1));
        const colorBin = Math.round(colorFactor * (COLOR_STEPS - 1));

        ctx.beginPath();
        ctx.fillStyle = colorLUT[hueBin * COLOR_STEPS + colorBin];
        ctx.arc(fieldCell.x, fieldCell.y, radius, 0, TWO_PI);
        ctx.fill();
    }

    /**
     * Draws the plot.
     */
    publicAPIs.drawPlot = () => {
        // Clears the canvas
        publicAPIs.clearPlot();

        // On white, the stronger the field the darker the dots
        const isLight = document.documentElement.dataset.theme === "light";
        if (isLight !== lutIsLight) {
            rebuildColorLUT(isLight);
        }
        const ink = isLight ? "#000000" : "#ffffff";

        // Checks if the simulation has to be relativistic or not relativistic
        if (relativistic) {
            const maxK = eventsSize - 1;
            const warmOffsets = [0, 1, -1, 2, -2];

            // Loops every field cell
            for (let i = 0; i < gridSize.x; i++) {
                const col = cellData[i];
                for (let j = 0; j < gridSize.y; j++) {
                    const fieldCell = col[j];
                    const fx = fieldCell.x;
                    const fy = fieldCell.y;

                    let foundK = -1;
                    let foundSlot = 0;
                    let dx = 0;
                    let dy = 0;
                    let distSq = 0;

                    // O(1) warm-start around previous frame's retarded event index
                    const prevK = fieldCell.previousEventIndex;
                    if (prevK >= 0 && prevK <= maxK) {
                        for (let w = 0; w < 5; w++) {
                            const k = prevK + warmOffsets[w];
                            if (k < 0 || k > maxK) continue;
                            let slot = eventHead - k;
                            if (slot < 0) slot += eventsSize;
                            const cx = fx - evX[slot];
                            const cy = fy - evY[slot];
                            const dSq = cx * cx + cy * cy;
                            if (dSq < rMaxSq[k] && dSq > rMinSq[k]) {
                                foundK = k;
                                foundSlot = slot;
                                dx = cx;
                                dy = cy;
                                distSq = dSq;
                                break;
                            }
                        }
                    }

                    // O(log K) binary search fallback using squared shell bounds (no sqrt)
                    if (foundK < 0) {
                        let lo = 0;
                        let hi = maxK;
                        while (lo <= hi) {
                            const mid = (lo + hi) >> 1;
                            let slot = eventHead - mid;
                            if (slot < 0) slot += eventsSize;
                            const cx = fx - evX[slot];
                            const cy = fy - evY[slot];
                            const dSq = cx * cx + cy * cy;
                            if (dSq <= rMinSq[mid]) {
                                hi = mid - 1;
                            } else if (dSq >= rMaxSq[mid]) {
                                lo = mid + 1;
                            } else {
                                foundK = mid;
                                foundSlot = slot;
                                dx = cx;
                                dy = cy;
                                distSq = dSq;
                                break;
                            }
                        }
                    }

                    fieldCell.previousEventIndex = foundK;

                    if (foundK >= 0) {
                        drawField(fieldCell, dx, dy, distSq, evAx[foundSlot], evAy[foundSlot]);
                    } else {
                        drawField(fieldCell, 0, 0, 0, 0, 0);
                    }
                }
            }
        } else {
            const ax = evAx[eventHead];
            const ay = evAy[eventHead];
            const qx = charge.x;
            const qy = charge.y;

            for (let i = 0; i < gridSize.x; i++) {
                const col = cellData[i];
                for (let j = 0; j < gridSize.y; j++) {
                    const fieldCell = col[j];
                    const dx = fieldCell.x - qx;
                    const dy = fieldCell.y - qy;
                    drawField(fieldCell, dx, dy, dx * dx + dy * dy, ax, ay);
                }
            }
        }

        // Draws the velocity vector
        ctx.beginPath();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2;
        ctx.moveTo(charge.x, charge.y);
        ctx.lineTo(charge.x + velocity.x, charge.y + velocity.y);
        ctx.stroke();

        // Draws the acceleration vector
        ctx.beginPath();
        ctx.strokeStyle = "rgb(176, 26, 0)";
        ctx.lineWidth = 8;
        ctx.moveTo(charge.x, charge.y);
        ctx.lineTo(charge.x + 2 * acceleration.x, charge.y + 2 * acceleration.y);
        ctx.stroke();

        // Draws the charged particle
        ctx.beginPath();
        ctx.fillStyle = ink;
        ctx.arc(charge.x, charge.y, 10, 0, TWO_PI);
        ctx.fill();
    }

    /**
     * Clears the plot.
     */
    publicAPIs.clearPlot = () => {
        ctx.fillStyle = document.documentElement.dataset.theme === "light" ? "#ffffff" : "#000000";
        ctx.fillRect(0, 0, width, height);
    }

    /*_______________________________________
    |   Getters and setters
    */

    /**
     * Gets the simulation status.
     * @returns True if the simulation is running, false otherwise.
     */
    publicAPIs.isRunning = () => {
        return running;
    }

    /**
     * Gets the simulation model.
     * @returns True if the model used for the simulation is relativistic, false otherwise.
     */
    publicAPIs.isRelativistic = () => {
        return relativistic;
    }

    // Runs the animation
    publicAPIs.update(options);

    // Returns public methods
    return publicAPIs;
}