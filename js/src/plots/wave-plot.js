/**
 * Plot of electromagnetic wave.
 * @param {Number} id Id of the signal plot.
 * @returns Public APIs.
 */
let wavePlot = function (id) {

    /**
     * Public methods.
     */
    let publicAPIs = {};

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
    let cellSize = 30;

    /**
     * Horizontal size of the cells grid.
     */
    let gridSize = { x: 0, y: 0 };

    /**
     * Matrix of cell center coordinates.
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
     * Previous positions of the charged particle.
     */
    let positions = [];

    /**
     * Velocity of the charged particle.
     */
    let velocity = { x: 0, y: 0 };

    /**
     * Previous velocities of the charged particle.
     */
    let velocities = [];

    /**
     * Current acceleration of the charged particle.
     */
    let acceleration = { x: 0, y: 0 };

    /**
     * Previous accelerations of the charged particle.
     */
    let accelerations = [];

    /**
     * Max number of stored accelerations and positions of the charged particle.
     */
    let eventsSize;

    /**
     * Number of frames over which acceleration is averaged.
     */
    let avgTime = 10;

    /*_______________________________________
    |   General variables
    */

    /**
     * True if running, false otherwise.
     */
    let running = false;

    /**
     * True if left mouse button is down, false otherwise.
     */
    let mouseDown = false;

    /**
     * Speed of light.
     */
    const c = 600;

    /**
     * Ture if it is a truly relativistic simulation, false otherwise.
     */
    let isTrulyRelativistic = true;

    /**
     * Updates the plot.
     * @param {*} inputSignal Signal function f(x), 
     * @param {*} options 
     */
    publicAPIs.update = function (inputSignal, options) {
        // Resizes canvas
        publicAPIs.resizeCanvas();

        // Updates here
        charge.x = Math.round(width / 2);
        charge.y = Math.round(height / 2);

        eventsSize = Math.ceil(Math.sqrt(width ** 2 + height ** 2) / c * 60) + 10;

        positions = Array(eventsSize).fill({ x: charge.x, y: charge.y });
        velocities = Array(avgTime).fill({ x: 0, y: 0 });
        accelerations = Array(eventsSize).fill({ x: 0, y: 0 });

        // Draws the plot
        publicAPIs.toggleAnimation();
        publicAPIs.drawPlot();
    }

    // On mouse down
    window.onmousedown = (e) => {
        if (e.button == 0) {
            mouseDown = true;
        }
    }

    // On mouse up
    window.onmouseup = (e) => {
        if (e.button == 0) {
            mouseDown = false;
        }
    }

    // On mouse move
    window.onmousemove = (e) => {
        mouse.x = e.pageX * dpi;
        mouse.y = e.pageY * dpi;
    }

    // On touch start
    window.ontouchstart = (e) => {
        mouseDown = true;
        storeTouchPosition(e);
    }

    // On touch end
    window.ontouchend = () => {
        mouseDown = false;
    }

    // On touch move
    window.ontouchmove = (e) => {
        storeTouchPosition(e);
    }

    /**
     * Stores the touch events.
     * @param {*} e Event
     */
    const storeTouchPosition = (e) => {
        e.preventDefault();
        let touches = e.changedTouches;

        mouse.x = touches[0].pageX * dpi;
        mouse.y = touches[0].pageY * dpi;
    }

    // On key up
    window.onkeyup = (e) => {
        if (e.code === "Enter") {
            // Switches between truly relativistic and not
            isTrulyRelativistic = !isTrulyRelativistic;
        }
    }

    /*_______________________________________
    |   Canvas
    */

    const plot = new plotStructure(id, { alpha: false });
    const ctx = plot.getCtx();

    /**
     * Resizes the canvas to fill the HTML canvas element.
     */
    publicAPIs.resizeCanvas = () => {
        plot.resizeCanvas();

        // Gets width and height form the plot structure
        width = plot.getWidth();
        height = plot.getHeight();

        // Calculates the numbers of cells on the x and y axes
        gridSize.x = Math.ceil(width / cellSize);
        gridSize.y = Math.ceil(height / cellSize);

        // Calculates the cell center coordinates
        cellData = [];
        for (let i = 0; i < gridSize.x; i++) {
            cellData[i] = [];
            for (let j = 0; j < gridSize.y; j++) {
                cellData[i][j] = {
                    x: i * cellSize + .5 * cellSize,
                    y: j * cellSize + .5 * cellSize,
                    intensity: new Float32Array(avgTime),
                    idx: 0,
                    lastK: 0
                }
            }
        }
    }

    /**
     * Toggles the animation on and off.
     */
    publicAPIs.toggleAnimation = () => {
        running = !running;
        if (running) {
            // Starts the animation
            requestAnimationFrame(animate);
        }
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

        // Draws what has to be drawn
        publicAPIs.drawPlot();

        // Keeps executing this function
        requestAnimationFrame(animate);
    }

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

        // Stores current velocity
        velocities.unshift({ x: velocity.x, y: velocity.y });
        // Limits the size of the stored velocities array
        if (velocities.length > avgTime - 1) velocities.pop();

        // Calculates acceleration
        acceleration.x = (velocities[0].x - velocities[avgTime - 1].x) / (avgTime - 1);
        acceleration.y = (velocities[0].y - velocities[avgTime - 1].y) / (avgTime - 1);

        // Stores current acceleration
        accelerations.unshift({ x: acceleration.x, y: acceleration.y });
        // Limits the size of the stored accelerations array
        if (accelerations.length > eventsSize) accelerations.pop();

        // Changes particle position
        charge.x += .05 * velocity.x;
        charge.y += .05 * velocity.y;

        // Stores current position
        positions.unshift({ x: charge.x, y: charge.y });
        // Limits the size of the stored positions array
        if (positions.length > eventsSize) positions.pop();
    }

    /**
     * Limits the current speed.
     * @param {*} maxVelocity Maximum speed.
     */
    const limitSpeed = (maxVelocity) => {
        // Calculates the velocity vector magnitude
        const velocityMagnitude = velocity.x * velocity.x + velocity.y * velocity.y;
        if (velocityMagnitude > maxVelocity * maxVelocity) {
            // Normalizes the velocity vector and multiply by maximum value
            const scale = maxVelocity / Math.sqrt(velocityMagnitude);
            velocity.x *= scale;
            velocity.y *= scale;
        }
    }

    const TWO_PI = Math.PI * 2;
    const ZERO_VEC = { x: 0, y: 0 };

    /**
     * Draws the plot.
     */
    publicAPIs.drawPlot = () => {

        // Clears the canvas
        publicAPIs.clearPlot();

        const cPerFrame = c / 60;
        const invCPerFrame = 60 / c;
        const maxK = eventsSize - 1;

        // Loops every field cell
        for (let i = 0; i < gridSize.x; i++) {
            const col = cellData[i];
            for (let j = 0; j < gridSize.y; j++) {
                // Gets the cell center coordinates
                const fieldCell = col[j];
                const fx = fieldCell.x;
                const fy = fieldCell.y;

                let dx = 0;
                let dy = 0;
                let distSq = 0;
                let retardedAcceleration = ZERO_VEC;

                if (isTrulyRelativistic) {
                    // Check near previous matched frame index first (O(1) in typical frames)
                    let matched = false;
                    const startK = Math.max(0, fieldCell.lastK - 2);
                    const endK = Math.min(maxK, fieldCell.lastK + 3);
                    for (let k = startK; k <= endK; k++) {
                        const pos = positions[k];
                        const tdx = fx - pos.x;
                        const tdy = fy - pos.y;
                        const tSq = tdx * tdx + tdy * tdy;
                        if (Math.abs(Math.sqrt(tSq) - cPerFrame * k) < cellSize) {
                            dx = tdx;
                            dy = tdy;
                            distSq = tSq;
                            retardedAcceleration = accelerations[k];
                            fieldCell.lastK = k;
                            matched = true;
                            break;
                        }
                    }
                    if (!matched) {
                        for (let k = 0; k < eventsSize; k++) {
                            const pos = positions[k];
                            const tdx = fx - pos.x;
                            const tdy = fy - pos.y;
                            const tSq = tdx * tdx + tdy * tdy;
                            if (Math.abs(Math.sqrt(tSq) - cPerFrame * k) < cellSize) {
                                dx = tdx;
                                dy = tdy;
                                distSq = tSq;
                                retardedAcceleration = accelerations[k];
                                fieldCell.lastK = k;
                                break;
                            }
                        }
                    }
                } else {
                    // Computes the distance
                    dx = fx - charge.x;
                    dy = fy - charge.y;
                    distSq = dx * dx + dy * dy;
                    // Computes the retarded acceleration, assuming the particle isn't moving much
                    const k = Math.min(maxK, Math.round(Math.sqrt(distSq) * invCPerFrame));
                    retardedAcceleration = accelerations[k] || ZERO_VEC;
                }

                // |sin(theta_d - theta_a)| * |a| / |d| === |dx * ay - dy * ax| / (dx^2 + dy^2)
                const fieldIntensity = distSq > 1e-6
                    ? Math.abs(dx * retardedAcceleration.y - dy * retardedAcceleration.x) / distSq
                    : 0;

                // Circular buffer for recent intensity history (replaces per-cell unshift/pop/spread)
                const hist = fieldCell.intensity;
                const prevIdx = fieldCell.idx;
                const oldestIntensity = hist[prevIdx];
                hist[prevIdx] = fieldIntensity;
                fieldCell.idx = (prevIdx + 1) % avgTime;

                let maxIntensity = 0;
                for (let h = 0; h < avgTime; h++) {
                    if (hist[h] > maxIntensity) maxIntensity = hist[h];
                }
                const intensityChange = maxIntensity > 0
                    ? Math.abs(fieldIntensity - oldestIntensity) / maxIntensity
                    : 0;

                // Sets the cell field dot radius
                let radius = 40 * fieldIntensity;
                if (radius < 0.35) continue;
                radius = radius > 20 ? cellSize : (radius > 3 ? Math.round(radius) : radius);

                // Sets the color coefficient for the cell field dot
                const colorFactor = constrain(fieldIntensity, 0, 1);

                ctx.beginPath();
                // Sets the field cell dot color
                ctx.fillStyle = 'hsl('
                    + (-10 + (1 - intensityChange) * 300) + ','
                    + (20 + 80 * colorFactor) + '%,'
                    + (30 + 60 * colorFactor) + '%)';

                // Draws the field cell dot
                ctx.arc(fx, fy, radius, 0, TWO_PI);
                ctx.fill();
            }
        }

        // Draws the velocity vector
        ctx.beginPath();
        ctx.strokeStyle = "rgb(255, 255, 255)";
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
        ctx.fillStyle = "rgb(255, 255, 255)";
        ctx.arc(charge.x, charge.y, 10, 0, TWO_PI);
        ctx.fill();
    }

    /**
     * Clears the plot.
     */
    publicAPIs.clearPlot = () => {
        ctx.fillStyle = "#000000";
        ctx.fillRect(0, 0, width, height);
    }

    // Returns public methods
    return publicAPIs;
}