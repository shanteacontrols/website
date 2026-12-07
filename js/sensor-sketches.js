// Browser adaptations of OpenDeck's Processing orientation_cube and heatmap examples.
const OpenDeckSensorSketches = (() => {
  const radians = Math.PI / 180;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const grid = { left: 10, top: 12, size: 368 };

  function proximityValue(position, settings) {
    // At the default 4x gain the virtual hand spans the sensor's full 8-bit range.
    const raw = clamp(Math.round(position * 255 * parseInt(settings.apds9960ProximityGain) / 4), 0, 255);
    const lower = settings.apds9960ProximityLowerValue, upper = settings.apds9960ProximityUpperValue;
    if (lower === upper) return raw >= upper ? 255 : 0;
    const low = Math.min(lower, upper), high = Math.max(lower, upper);
    const scaled = Math.floor(255 * (clamp(raw, low, high) - low) / (high - low));
    return lower > upper ? 255 - scaled : scaled;
  }

  function rotateX([x, y, z], a) {
    return [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
  }
  function rotateY([x, y, z], a) {
    return [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];
  }
  function rotateZ([x, y, z], a) {
    return [x * Math.cos(a) - y * Math.sin(a), y * Math.cos(a) + x * Math.sin(a), z];
  }

  function drawCube(ctx, yaw, pitch, roll, settings, trail) {
    const [z, y, x] = [yaw, pitch, roll].map(angle => angle * radians);
    // The sketch applies the quaternion basis, or Processing's Z-X-Y Euler fallback.
    const eulerView = settings.enableBno085Euler && !settings.enableBno085Quaternion;
    const body = point => rotateZ(eulerView ? rotateX(rotateY(point, x), y) : rotateY(rotateX(point, x), y), z);
    function project(point) {
      const [px, py, pz] = rotateX(rotateZ(point, -0.72), -0.52);
      const scale = 0.61 * 1200 / (1200 - pz);
      return [ctx.canvas.width / 2 + px * scale, ctx.canvas.height / 2 + py * scale, pz];
    }
    function stroke(from, to, color, width) {
      ctx.beginPath();
      ctx.moveTo(...project(from).slice(0, 2));
      ctx.lineTo(...project(to).slice(0, 2));
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    for (let i = -240; i <= 240; i += 60) {
      stroke([-240, i, 150], [240, i, 150], '#40444a', 1);
      stroke([i, -240, 150], [i, 240, 150], '#40444a', 1);
    }
    const axes = [[1, 0, 0], [0, -1, 0], [0, 0, -1]];
    const colors = ['#fa6161', '#52ce88', '#569aff'];
    axes.forEach((axis, i) => {
      stroke(axis.map(v => v * -280), axis.map(v => v * 280), colors[i] + '66', 1.4);
    });
    const tip = body([0, -220, -120]);
    const last = trail[trail.length - 1];
    if (!last || Math.hypot(...tip.map((v, i) => v - last[i])) > 2) {
      trail.push(tip);
      if (trail.length > 140) trail.shift();
    }
    for (let i = 1; i < trail.length; i++) {
      stroke(trail[i - 1], trail[i], 'rgba(255,180,40,' + (0.12 + 0.6 * i / trail.length) + ')', 2);
    }
    axes.forEach((axis, i) => stroke([0, 0, 0], body(axis.map(v => v * 210)), colors[i], 3));

    const corners = Array.from({ length: 8 }, (_, i) =>
      project(body([i & 1 ? 140 : -140, i & 2 ? 89 : -89, i & 4 ? 69 : -69])));
    const faces = [
      [[0, 1, 3, 2], [26, 125, 240], [0, 0, -1]], [[4, 5, 7, 6], [18, 72, 135], [0, 0, 1]],
      [[0, 1, 5, 4], [245, 155, 20], [0, -1, 0]], [[2, 3, 7, 6], [115, 60, 210], [0, 1, 0]],
      [[1, 3, 7, 5], [235, 65, 65], [1, 0, 0]], [[0, 2, 6, 4], [35, 180, 115], [-1, 0, 0]]
    ];
    const depth = face => face[0].reduce((sum, i) => sum + corners[i][2], 0);
    faces.sort((a, b) => depth(a) - depth(b)).forEach(([indices, color, normal]) => {
      ctx.beginPath();
      indices.forEach((index, i) => {
        const [px, py] = corners[index];
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      const [nx, ny, nz] = body(normal);
      const light = 0.72 + 0.48 * Math.max(0, 0.35 * nx - 0.55 * ny + 0.72 * nz);
      ctx.fillStyle = 'rgb(' + color.map(component => Math.round(component * light)).join(',') + ')';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.62)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    });

    const packets = [];
    if (settings.enableBno085Quaternion) {
      const [cy, cp, cr] = [z, y, x].map(a => Math.cos(a / 2));
      const [sy, sp, sr] = [z, y, x].map(a => Math.sin(a / 2));
      const q = [
        cr * cp * cy + sr * sp * sy, sr * cp * cy - cr * sp * sy,
        cr * sp * cy + sr * cp * sy, cr * cp * sy - sr * sp * cy
      ];
      packets.push('quaternion  ' + q.map(v => v.toFixed(3)).join('  '));
    }
    if (settings.enableBno085Euler) packets.push('euler  ' + [yaw, pitch, roll].map(v => v.toFixed(1)).join('  '));
    if (settings.enableBno085Gravity) {
      const gravity = [-Math.sin(y), Math.sin(x) * Math.cos(y), Math.cos(x) * Math.cos(y)];
      packets.push('gravity  ' + gravity.map(v => (v * 9.81).toFixed(2)).join('  '));
    }
    return packets.map(packet => '/opendeck/sensors/bno085/' + packet).join('\n');
  }

  function heatColor(heat) {
    // Processing uses HSV: hue 220 to 0, saturation 90%, brightness 30 to 100%.
    const brightness = 0.3 + heat * 0.7;
    const lightness = brightness * 0.55;
    const saturation = (brightness - lightness) / Math.min(lightness, 1 - lightness);
    return 'hsl(' + (220 * (1 - heat)) + ',' + saturation * 100 + '%,' + lightness * 100 + '%)';
  }

  function drawHeatmap(ctx, targetX, targetY, distance, settings) {
    const n = parseInt(settings.vl53l5cxResolution);
    const cell = grid.size / n;
    const mode = settings.vl53l5cxOutputMode;
    let nearest = [0, -1, -1, -1];
    const rows = Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => {
      // Mirror both axes like the receiving sketch. Model a rounded hand in front of a far wall.
      const dx = (n - 0.5 - x) / n - targetX;
      const dy = (n - 0.5 - y) / n - targetY;
      const radius = (dx / 0.22) ** 2 + (dy / 0.3) ** 2;
      const mm = radius < 1 ? Math.min(1800, Math.round(distance + 150 * radius)) : 1800;
      if (mm < settings.vl53l5cxDistanceLowerValue ||
          (settings.vl53l5cxDistanceUpperValue && mm > settings.vl53l5cxDistanceUpperValue)) return 0;
      if (!nearest[0] || mm < nearest[0]) nearest = [mm, y * n + x, x, y];
      return mm;
    }));

    let weight = 0, weightedX = 0, weightedY = 0, nearZones = 0;
    ctx.font = '500 ' + (n === 8 ? 12 : 17) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    rows.forEach((row, y) => row.forEach((mm, x) => {
      const left = grid.left + (n - 1 - x) * cell;
      const top = grid.top + (n - 1 - y) * cell;
      const isNearest = nearest[1] === y * n + x;
      const visible = mm && (mode !== 'Nearest' || isNearest);
      const heat = clamp((1800 - mm) / (1800 - 120), 0, 1);
      ctx.beginPath();
      ctx.roundRect(left + 2, top + 2, cell - 4, cell - 4, 4);
      ctx.fillStyle = visible ? heatColor(heat) : '#303237';
      ctx.fill();
      if (isNearest) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      if (!visible) return;
      ctx.fillStyle = heat > 0.3 && heat < 0.86 ? '#151719' : '#fff';
      ctx.fillText(String(mm), left + cell / 2, top + cell / 2);
      if (heat > 0.12) {
        const w = heat * heat;
        weight += w;
        weightedX += (left + cell / 2) * w;
        weightedY += (top + cell / 2) * w;
        nearZones++;
      }
    }));
    if (weight && mode !== 'Nearest') {
      ctx.beginPath();
      ctx.arc(weightedX / weight, weightedY / weight,
        cell * clamp(0.7 + Math.sqrt(nearZones) * 0.28, 0.9, 3.2) / 2, 0, 2 * Math.PI);
      ctx.strokeStyle = 'rgba(255,255,255,.8)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (mode === 'Disabled') return '';
    const prefix = '/opendeck/sensors/vl53l5cx/';
    if (mode === 'Nearest') return prefix + 'nearest  ' + nearest.join(' ');
    return rows.map((row, i) => prefix + 'row/' + i + '  ' + row.join(' ')).join('\n');
  }

  function mount(kind, canvas, changed) {
    const orientation = kind === 'tilt';
    canvas.width = orientation ? 600 : grid.left * 2 + grid.size;
    canvas.height = orientation ? 360 : grid.top * 2 + grid.size;
    canvas.classList.add('processing-sketch');
    if (!orientation) canvas.classList.add('depth-heatmap');
    canvas.setAttribute('role', 'group');
    canvas.setAttribute('aria-describedby', 'od-instruction');
    let x = 0.5, y = 0.5;
    const trail = [];
    const label = document.createElement('label');
    label.className = 'sketch-range';
    label.append(orientation ? 'Roll' : 'Hand distance');
    const range = document.createElement('input');
    range.type = 'range';
    range.min = orientation ? -180 : 120;
    range.max = orientation ? 180 : 1800;
    range.value = orientation ? 0 : 550;
    label.append(range);
    const reading = document.createElement('span');
    reading.setAttribute('aria-hidden', 'true');
    label.append(reading);
    canvas.after(label);
    range.addEventListener('input', changed);

    let pointer = null, lastX = 0, lastY = 0;
    function move(event) {
      const rect = canvas.getBoundingClientRect();
      if (orientation) {
        x += (event.clientX - lastX) / rect.width;
        y = clamp(y + (event.clientY - lastY) / rect.height, 0, 1);
        x -= Math.floor(x);
      } else {
        x = clamp(((event.clientX - rect.left) * canvas.width / rect.width - grid.left) / grid.size, 0, 1);
        y = clamp(((event.clientY - rect.top) * canvas.height / rect.height - grid.top) / grid.size, 0, 1);
      }
      lastX = event.clientX;
      lastY = event.clientY;
      changed();
    }
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0 || pointer !== null) return;
      pointer = event.pointerId;
      canvas.setPointerCapture(pointer);
      lastX = event.clientX;
      lastY = event.clientY;
      move(event);
    });
    canvas.addEventListener('pointermove', event => { if (pointer === event.pointerId) move(event); });
    canvas.addEventListener('lostpointercapture', event => { if (pointer === event.pointerId) pointer = null; });
    canvas.addEventListener('keydown', event => {
      const step = orientation ? 1 / 36 : 1 / 8;
      switch (event.key) {
        case 'ArrowLeft': x -= step; break;
        case 'ArrowRight': x += step; break;
        case 'ArrowUp': y -= step; break;
        case 'ArrowDown': y += step; break;
        default: return;
      }
      event.preventDefault();
      x = orientation ? x - Math.floor(x) : clamp(x, 0, 1);
      y = clamp(y, 0, 1);
      changed();
    });

    return settings => {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const value = range.valueAsNumber;
      reading.textContent = value + (orientation ? '°' : ' mm');
      range.setAttribute('aria-valuetext', value + (orientation ? ' degrees' : ' millimeters'));
      if (orientation) {
        const yaw = (x - 0.5) * 360, pitch = (0.5 - y) * 180;
        canvas.setAttribute('aria-label', 'Orientation cube, yaw ' + Math.round(yaw) + '°, pitch ' + Math.round(pitch) + '°, roll ' + value + '°');
        return drawCube(ctx, yaw, pitch, value, settings, trail);
      }
      canvas.setAttribute('aria-label', 'Distance heatmap, hand at ' + Math.round(x * 100) + '% across, ' + Math.round(y * 100) + '% down');
      return drawHeatmap(ctx, x, y, value, settings);
    };
  }
  return { mount, proximityValue };
})();

if (typeof module !== 'undefined') module.exports = OpenDeckSensorSketches;
