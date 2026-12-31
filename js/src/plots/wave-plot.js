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

        positions = Array(eventsSize).fill({ x: charge.x, y: charge.y });
        velocities = Array(avgTime).fill({ x: 0, y: 0 });
        accelerations = Array(eventsSize).fill({ x: 0, y: 0 });

        // Draws the plot
        publicAPIs.toggleAnimation();
        publicAPIs.drawPlot();
    }

    // On mouse down, or finger on the screen
    document.getElementById("canvas-" + id).onpointerdown = (e) => {
        if (e.button == 0) {
            mouseDown = true;
            storePosition(e);
            e.target.setPointerCapture(e.pointerId);
            document.getElementById("hint").hidden = true;
        }
    }

    // On mouse or finger up
    window.onpointerup = window.onpointercancel = () => {
        mouseDown = false;
    }

    // On mouse or finger move
    window.onpointermove = (e) => {
        storePosition(e);
    }

    /**
     * Stores the position of the mouse, or of the finger.
     * @param {*} e Event
     */
    const storePosition = (e) => {
        if (!e.isPrimary) return;

        mouse.x = e.pageX * dpi;
        mouse.y = e.pageY * dpi;
    }

    // On key up
    window.onkeyup = (e) => {
        if (e.code === "Enter" && e.target.tagName !== "BUTTON") {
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

        // A bigger screen needs a longer past, and the charge stays inside a smaller one
        eventsSize = Math.ceil(Math.sqrt(width ** 2 + height ** 2) / c * 60) + 10;
        while (positions.length > 0 && positions.length < eventsSize) {
            positions.push(positions[positions.length - 1]);
        }
        while (accelerations.length > 0 && accelerations.length < eventsSize) {
            accelerations.push({ x: 0, y: 0 });
        }
        charge.x = constrain(charge.x, 0, width);
        charge.y = constrain(charge.y, 0, height);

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
                    intensity: Array(avgTime).fill(0)
                }
            }
        }
    }

    /**
     * Toggles the animation on and off.
     * @returns True if it is running now, false otherwise.
     */
    publicAPIs.toggleAnimation = () => {
        running = !running;
        if (running) {
            // Starts the animation
            requestAnimationFrame(animate);
        }
        return running;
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
            velocity.x = velocity.x / Math.sqrt(velocityMagnitude) * maxVelocity;
            velocity.y = velocity.y / Math.sqrt(velocityMagnitude) * maxVelocity;
        }
    }

    /**
     * Draws the plot.
     */
    publicAPIs.drawPlot = () => {

        // Clears the canvas
        publicAPIs.clearPlot();

        // On white, the stronger the field the darker the dots
        const isLight = document.documentElement.dataset.theme === "light";
        const ink = isLight ? "#000000" : "#ffffff";

        // Sets the color of the electric field
        // ctx.fillStyle = "rgb(150, 150, 150)";

        // Loops every field cell
        for (let i = 0; i < gridSize.x; i++) {
            for (let j = 0; j < gridSize.y; j++) {
                // Gets the cell center coordinates
                const fieldCell = cellData[i][j];

                let fieldIntensity = 0;
                let distanceToCharge;
                let distanceToChargeAbs;
                // No acceleration, if it happened too long ago
                let retardedAcceleration = { x: 0, y: 0 };

                if (isTrulyRelativistic) {
                    // If the simulation is truly relativistic, looks event at distance c * t', where t' is the event time
                    for (let k = 0; k < eventsSize; k++) {
                        // Computes the distance to charge position at time t'
                        distanceToCharge = { x: fieldCell.x - positions[k].x, y: fieldCell.y - positions[k].y };
                        distanceToChargeAbs = Math.sqrt(distanceToCharge.x ** 2 + distanceToCharge.y ** 2);
                        // Computes difference between the distance to the charge and c * t'
                        const distanceDelta = Math.abs(distanceToChargeAbs - c * k / 60);

                        if (distanceDelta < cellSize) {
                            // Stores the retarded acceleration if the difference is lower the the cell size
                            retardedAcceleration = accelerations[k];
                            k = eventsSize;
                        }
                    }
                } else {
                    // Computes the distance
                    distanceToCharge = { x: fieldCell.x - charge.x, y: fieldCell.y - charge.y };
                    distanceToChargeAbs = Math.sqrt(distanceToCharge.x ** 2 + distanceToCharge.y ** 2);
                    // Computes the retarded acceleration, assuming the particle isn't moving much
                    retardedAcceleration = accelerations[Math.round(60 * distanceToChargeAbs / c)] || retardedAcceleration;
                }

                // Computes the sine of the angle between the charged and the retarded acceleration
                const distanceAngle = Math.atan2(distanceToCharge.x, distanceToCharge.y);
                const accelerationAngle = Math.atan2(retardedAcceleration.x, retardedAcceleration.y);
                const angleFactor = Math.sin(distanceAngle - accelerationAngle);

                // Computes the field intensity, approximated by sin(angle) * acceleration / distance
                fieldIntensity = Math.abs(angleFactor)
                    * Math.sqrt(retardedAcceleration.x ** 2 + retardedAcceleration.y ** 2) / distanceToChargeAbs;

                // Stores the intensity of the current field cell
                fieldCell.intensity.unshift(fieldIntensity);
                if (fieldCell.intensity.length > avgTime - 1) fieldCell.intensity.pop();

                // Computes the 
                const intensityChange = Math.abs(fieldIntensity - fieldCell.intensity[avgTime - 1]) / Math.max(...fieldCell.intensity);
                // intensityChange = 1 - (intensityChange > 1 ? 1 : intensityChange);

                // Sets the color coefficient for the cell field dot
                const colorFactor = constrain(fieldIntensity, 0, 1);

                // Sets the cell field dot radius
                let radius = 0 + 40 * fieldIntensity;
                radius = radius > 20 ? cellSize : (radius > 3 ? Math.round(radius) : radius);

                ctx.beginPath();
                // Sets the field cell dot color
                ctx.fillStyle = 'hsl('
                    + (-10 + (1 - intensityChange) * 300) + ','
                    + (20 + 80 * colorFactor) + '%,'
                    + (isLight ? 70 - 40 * colorFactor : 30 + 60 * colorFactor) + '%)';

                // Draws the field cell dot
                ctx.arc(fieldCell.x, fieldCell.y, radius, 0, 360);
                ctx.fill();
                ctx.closePath();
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
        ctx.arc(charge.x, charge.y, 10, 0, 360);
        ctx.fill();
        ctx.closePath();
    }

    /**
     * Clears the plot.
     */
    publicAPIs.clearPlot = () => {
        ctx.fillStyle = document.documentElement.dataset.theme === "light" ? "#ffffff" : "#000000";

        ctx.beginPath();
        ctx.rect(0, 0, width, height);
        ctx.fill();
        ctx.closePath();
    }

    // Returns public methods
    return publicAPIs;
}