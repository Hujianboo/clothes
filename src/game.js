import Phaser from 'phaser';
import bgUrl from '../bg.png';

const imageModules = import.meta.glob('../pics/*/*.{png,jpg,jpeg,webp}', {
  eager: true,
  import: 'default',
  query: '?url'
});

const characters = buildCharacterList(imageModules);

const baseTearRadius = 38;
const baseEdgeCell = 6;
const frameMargin = 24;
const frameSize = 22;
const matSize = 10;
const maxPlayAreaW = 1500;
const maxPlayAreaH = 980;

function buildCharacterList(modules) {
  const groups = new Map();

  for (const [path, url] of Object.entries(modules)) {
    const match = path.match(/\.\.\/pics\/([^/]+)\/(cover|inner)\.(png|jpe?g|webp)$/i);
    if (!match) continue;

    const [, id, kind] = match;
    const group = groups.get(id) || { id, name: toTitle(id), cover: null, inner: null };
    group[kind] = url;
    groups.set(id, group);
  }

  return [...groups.values()]
    .filter((item) => item.cover && item.inner)
    .sort((a, b) => a.name.localeCompare(b.name));
}

function toTitle(value) {
  return value
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function createTextButton(scene, x, y, label, onClick) {
  const text = scene.add.text(0, 0, label, {
    fontFamily: 'Arial, sans-serif',
    fontSize: '18px',
    fontStyle: '700',
    color: '#111111'
  }).setOrigin(0.5);

  const paddingX = 22;
  const paddingY = 12;
  const bg = scene.add.graphics();
  const w = text.width + paddingX * 2;
  const h = text.height + paddingY * 2;

  bg.fillStyle(0xf1f1f1, 1);
  bg.fillRoundedRect(-w / 2, -h / 2, w, h, 12);

  const button = scene.add.container(x, y, [bg, text])
    .setSize(w, h)
    .setInteractive({ useHandCursor: true });

  button.on('pointerdown', onClick);
  button.on('pointerover', () => bg.clear().fillStyle(0xf6d68a, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 12));
  button.on('pointerout', () => bg.clear().fillStyle(0xf1f1f1, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 12));

  return button;
}

function drawBackground(scene) {
  const bg = scene.add.image(scene.scale.width / 2, scene.scale.height / 2, 'bg')
    .setDepth(-100)
    .setOrigin(0.5);
  const source = scene.textures.get('bg').getSourceImage();
  const scale = Math.min(scene.scale.width / source.width, scene.scale.height / source.height);
  bg.setScale(scale);

  const veil = scene.add.graphics().setDepth(-99);
  veil.fillStyle(0x000000, 0.45);
  veil.fillRect(0, 0, scene.scale.width, scene.scale.height);
}

class MenuScene extends Phaser.Scene {
  constructor() {
    super('menu');
    this.scrollY = 0;
    this.maxScrollY = 0;
    this.dragStartY = 0;
    this.dragStartScrollY = 0;
    this.isScrolling = false;
    this.menuContent = null;
  }

  preload() {
    this.load.image('bg', bgUrl);
    for (const character of characters) {
      this.load.image(`cover:${character.id}`, character.cover);
    }
  }

  create() {
    this.cameras.main.setBackgroundColor('#111111');
    this.drawMenu();
    this.scale.on('resize', this.drawMenu, this);
  }

  shutdown() {
    this.scale.off('resize', this.drawMenu, this);
  }

  drawMenu() {
    this.children.removeAll();

    const width = this.scale.width;
    const height = this.scale.height;
    const safeW = this.getBackgroundSafeWidth();
    const margin = Math.max(18, Math.min(width, height) * 0.035);
    const contentW = Math.min(width - margin * 2, safeW * 0.94);
    const contentX = (width - contentW) / 2;

    drawBackground(this);

    this.add.text(contentX, margin, '选择相框', {
      fontFamily: 'Arial, sans-serif',
      fontSize: `${Math.max(30, Math.floor(width * 0.032))}px`,
      fontStyle: '700',
      color: '#ffffff'
    });

    this.add.text(contentX, margin + 54, '选择一张外图开始游玩。按住鼠标或触摸拖动，撕开外层图片。', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '18px',
      color: '#c9c9c9'
    });

    this.menuContent = this.add.container(0, 0);

    const columns = width < 760 ? 1 : 2;
    const gap = Math.max(18, contentW * 0.025);
    const cardW = (contentW - gap * (columns - 1)) / columns;
    const cardH = cardW * 0.78;
    const startY = margin + 110;

    characters.forEach((character, index) => {
      const col = index % columns;
      const row = Math.floor(index / columns);
      const x = contentX + col * (cardW + gap);
      const y = startY + row * (cardH + gap);
      this.createCard(character, x, y, cardW, cardH);
    });

    const rows = Math.ceil(characters.length / columns);
    const totalH = startY + rows * cardH + Math.max(0, rows - 1) * gap + margin;
    this.maxScrollY = Math.max(0, totalH - height);
    this.scrollY = Phaser.Math.Clamp(this.scrollY, 0, this.maxScrollY);
    this.menuContent.y = -this.scrollY;
    this.setupMenuScroll();

    if (characters.length === 0) {
      this.add.text(width / 2, height / 2, '没有找到 pics/*/cover 与 inner 图片组', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '22px',
        color: '#ffffff'
      }).setOrigin(0.5);
    }
  }

  createCard(character, x, y, w, h) {
    const card = this.add.container(x + w / 2, y + h / 2);

    const cover = this.add.image(0, 0, `cover:${character.id}`)
      .setOrigin(0.5);
    const source = this.textures.get(`cover:${character.id}`).getSourceImage();
    const scale = Math.min((w - 58) / source.width, (h - 58) / source.height);
    const imageW = source.width * scale;
    const imageH = source.height * scale;
    cover.setDisplaySize(imageW, imageH);

    const frameBounds = this.getMiniFrameBounds(imageW, imageH);
    const frame = this.drawMiniFrame(-imageW / 2, -imageH / 2, imageW, imageH);
    const hitZone = this.add.zone(0, 0, frameBounds.w, frameBounds.h)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    card.add([frame, cover, hitZone]);
    card.setSize(frameBounds.w, frameBounds.h);
    hitZone.on('pointerup', () => {
      if (!this.isScrolling) this.scene.start('tear', { character });
    });
    hitZone.on('pointerover', () => {
      card.setScale(1.025);
    });
    hitZone.on('pointerout', () => {
      card.setScale(1);
    });

    this.menuContent.add(card);
  }

  getMiniFrameBounds(imageW, imageH) {
    const miniMat = 8;
    const miniFrame = 18;
    const w = imageW + miniMat * 2 + miniFrame * 2;
    const h = imageH + miniMat * 2 + miniFrame * 2;
    return {
      x: -w / 2,
      y: -h / 2,
      w,
      h
    };
  }

  drawMiniFrame(imageX, imageY, imageW, imageH) {
    const g = this.add.graphics();
    const miniMat = 8;
    const miniFrame = 18;
    const matX = imageX - miniMat;
    const matY = imageY - miniMat;
    const matW = imageW + miniMat * 2;
    const matH = imageH + miniMat * 2;
    const frameX = matX - miniFrame;
    const frameY = matY - miniFrame;
    const frameW = matW + miniFrame * 2;
    const frameH = matH + miniFrame * 2;

    g.fillStyle(0x000000, 0.25);
    g.fillRoundedRect(frameX + 6, frameY + 8, frameW, frameH, 14);
    g.fillStyle(0x6b3f18, 1);
    g.fillRoundedRect(frameX, frameY, frameW, frameH, 14);
    g.fillStyle(0xb98231, 1);
    g.fillRoundedRect(frameX + 5, frameY + 5, frameW - 10, frameH - 10, 11);
    g.fillStyle(0x4a2a10, 1);
    g.fillRoundedRect(frameX + 12, frameY + 12, frameW - 24, frameH - 24, 8);
    g.fillStyle(0xf3eee3, 1);
    g.fillRoundedRect(matX, matY, matW, matH, 6);
    g.fillStyle(0xd8ccba, 1);
    g.fillRect(imageX - 1, imageY - 1, imageW + 2, imageH + 2);
    g.lineStyle(2, 0xf6d68a, 0.75);
    g.strokeRoundedRect(frameX + 5, frameY + 5, frameW - 10, frameH - 10, 11);
    return g;
  }

  getBackgroundSafeWidth() {
    const bg = this.textures.get('bg').getSourceImage();
    const scale = Math.min(this.scale.width / bg.width, this.scale.height / bg.height);
    return bg.width * scale;
  }

  setupMenuScroll() {
    this.input.removeAllListeners();
    this.input.on('wheel', (_pointer, _objects, _dx, dy) => {
      this.scrollY = Phaser.Math.Clamp(this.scrollY + dy * 0.7, 0, this.maxScrollY);
      this.menuContent.y = -this.scrollY;
    });

    this.input.on('pointerdown', (pointer) => {
      this.dragStartY = pointer.y;
      this.dragStartScrollY = this.scrollY;
      this.isScrolling = false;
    });

    this.input.on('pointermove', (pointer) => {
      if (!pointer.isDown) return;
      const delta = pointer.y - this.dragStartY;
      if (Math.abs(delta) > 8) this.isScrolling = true;
      this.scrollY = Phaser.Math.Clamp(this.dragStartScrollY - delta, 0, this.maxScrollY);
      this.menuContent.y = -this.scrollY;
    });

    this.input.on('pointerup', () => {
      this.time.delayedCall(50, () => {
        this.isScrolling = false;
      });
    });
  }
}

class TearScene extends Phaser.Scene {
  constructor() {
    super('tear');
    this.character = null;
    this.isDragging = false;
    this.lastPoint = null;
    this.revealMask = null;
    this.edgeLayer = null;
    this.progressText = null;
    this.coverage = null;
    this.cols = 0;
    this.rows = 0;
    this.revealed = 0;
    this.totalSamples = 0;
    this.sampleGrid = [];
    this.imageSourceW = 1;
    this.imageSourceH = 1;
    this.tearRadius = baseTearRadius;
    this.edgeCell = baseEdgeCell;
  }

  init(data) {
    this.character = data.character;
  }

  preload() {
    if (!this.textures.exists('bg')) {
      this.load.image('bg', bgUrl);
    }
    this.load.image(`inner:${this.character.id}`, this.character.inner);
    this.load.image(`top:${this.character.id}`, this.character.cover);
  }

  create() {
    this.cameras.main.setBackgroundColor('#050505');

    const topSource = this.textures.get(`top:${this.character.id}`).getSourceImage();
    this.imageSourceW = topSource.width;
    this.imageSourceH = topSource.height;

    this.rebuildScene();
    this.scale.on('resize', this.handleResize, this);
  }

  shutdown() {
    this.scale.off('resize', this.handleResize, this);
  }

  handleResize() {
    this.scene.restart({ character: this.character });
  }

  rebuildScene() {
    this.children.removeAll();
    this.isDragging = false;
    this.lastPoint = null;
    this.revealed = 0;
    this.sampleGrid = [];

    const { scale, offsetX, offsetY } = this.fitImage();
    this.imageScale = scale;
    this.imageX = offsetX;
    this.imageY = offsetY;
    this.imageW = this.imageSourceW * scale;
    this.imageH = this.imageSourceH * scale;
    this.configureTearSize();

    drawBackground(this);
    this.drawPictureFrame();

    this.add.image(offsetX, offsetY, `inner:${this.character.id}`)
      .setOrigin(0)
      .setDisplaySize(this.imageW, this.imageH);

    this.topImage = this.add.image(offsetX, offsetY, `top:${this.character.id}`)
      .setOrigin(0)
      .setDisplaySize(this.imageW, this.imageH);

    this.revealMask = this.make.graphics({ x: 0, y: 0, add: false });
    this.topImage.setMask(this.revealMask.createGeometryMask());
    this.topImage.mask.invertAlpha = true;

    this.edgeLayer = this.add.graphics();
    this.edgeLayer.setDepth(10);

    this.drawPictureFrameOverlay();
    this.drawHud();
    this.initCoverage();
    this.initProgressGrid();
    this.registerInput();
  }

  drawHud() {
    this.progressText = this.add.text(24, 22, '撕开 0%', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '20px',
      color: '#ffffff',
      stroke: '#000000',
      strokeThickness: 4
    }).setDepth(20);

    this.add.text(24, 52, this.character.name, {
      fontFamily: 'Arial, sans-serif',
      fontSize: '16px',
      color: '#c9c9c9',
      stroke: '#000000',
      strokeThickness: 3
    }).setDepth(20);

    createTextButton(this, this.scale.width - 172, 42, '重置', () => this.scene.restart({ character: this.character })).setDepth(20);
    createTextButton(this, this.scale.width - 72, 42, '首页', () => this.scene.start('menu')).setDepth(20);
  }

  configureTearSize() {
    const minViewport = Math.min(this.scale.width, this.scale.height);
    const imageMin = Math.min(this.imageW, this.imageH);
    const viewportFactor = Phaser.Math.Clamp(minViewport / 840, 0.42, 1);
    const imageFactor = Phaser.Math.Clamp(imageMin / 720, 0.45, 1);
    const factor = Math.min(viewportFactor, imageFactor);

    this.tearRadius = Math.round(baseTearRadius * factor);
    this.edgeCell = Math.max(3, Math.round(baseEdgeCell * factor));
  }

  fitImage() {
    const viewW = Math.min(this.scale.width, maxPlayAreaW);
    const viewH = Math.min(this.scale.height, maxPlayAreaH);
    const imageMargin = frameMargin + frameSize + matSize;
    const scale = Math.min(
      (viewW - imageMargin * 2) / this.imageSourceW,
      (viewH - imageMargin * 2) / this.imageSourceH
    );

    return {
      scale,
      offsetX: (this.scale.width - this.imageSourceW * scale) / 2,
      offsetY: (this.scale.height - this.imageSourceH * scale) / 2
    };
  }

  drawPictureFrame() {
    const g = this.add.graphics();
    const matX = this.imageX - matSize;
    const matY = this.imageY - matSize;
    const matW = this.imageW + matSize * 2;
    const matH = this.imageH + matSize * 2;
    const frameX = matX - frameSize;
    const frameY = matY - frameSize;
    const frameW = matW + frameSize * 2;
    const frameH = matH + frameSize * 2;

    g.setDepth(-2);
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(frameX + 12, frameY + 16, frameW, frameH, 18);

    g.fillStyle(0x6b3f18, 1);
    g.fillRoundedRect(frameX, frameY, frameW, frameH, 18);
    g.fillStyle(0xb98231, 1);
    g.fillRoundedRect(frameX + 7, frameY + 7, frameW - 14, frameH - 14, 14);
    g.fillStyle(0x4a2a10, 1);
    g.fillRoundedRect(frameX + 17, frameY + 17, frameW - 34, frameH - 34, 10);

    g.fillStyle(0xf3eee3, 1);
    g.fillRoundedRect(matX, matY, matW, matH, 8);
    g.fillStyle(0xd8ccba, 1);
    g.fillRect(this.imageX - 2, this.imageY - 2, this.imageW + 4, this.imageH + 4);
  }

  drawPictureFrameOverlay() {
    const g = this.add.graphics();
    const matX = this.imageX - matSize;
    const matY = this.imageY - matSize;
    const matW = this.imageW + matSize * 2;
    const matH = this.imageH + matSize * 2;
    const frameX = matX - frameSize;
    const frameY = matY - frameSize;
    const frameW = matW + frameSize * 2;
    const frameH = matH + frameSize * 2;

    g.setDepth(8);
    g.lineStyle(3, 0xf6d68a, 0.75);
    g.strokeRoundedRect(frameX + 8, frameY + 8, frameW - 16, frameH - 16, 14);
    g.lineStyle(2, 0x2b1809, 0.65);
    g.strokeRoundedRect(frameX + 20, frameY + 20, frameW - 40, frameH - 40, 10);
    g.lineStyle(2, 0xffffff, 0.45);
    g.strokeRect(this.imageX - 1, this.imageY - 1, this.imageW + 2, this.imageH + 2);
  }

  initCoverage() {
    this.cols = Math.ceil(this.scale.width / this.edgeCell);
    this.rows = Math.ceil(this.scale.height / this.edgeCell);
    this.coverage = new Uint8Array(this.cols * this.rows);
  }

  registerInput() {
    this.input.removeAllListeners();
    this.input.on('pointerdown', (pointer) => {
      this.isDragging = true;
      this.lastPoint = { x: pointer.x, y: pointer.y };
      this.tearAt(pointer.x, pointer.y);
      this.redrawEdge();
    });

    this.input.on('pointermove', (pointer) => {
      if (!this.isDragging) return;
      this.tearLine(this.lastPoint.x, this.lastPoint.y, pointer.x, pointer.y);
      this.lastPoint = { x: pointer.x, y: pointer.y };
      this.redrawEdge();
    });

    this.input.on('pointerup', () => this.stopDragging());
    this.input.on('pointerupoutside', () => this.stopDragging());
    this.input.on('gameout', () => this.stopDragging());
  }

  stopDragging() {
    this.isDragging = false;
    this.lastPoint = null;
  }

  tearLine(x1, y1, x2, y2) {
    const dist = Phaser.Math.Distance.Between(x1, y1, x2, y2);
    const step = Math.max(3, this.tearRadius * 0.28);
    const count = Math.max(1, Math.ceil(dist / step));

    for (let i = 0; i <= count; i += 1) {
      const t = i / count;
      this.tearAt(
        Phaser.Math.Linear(x1, x2, t),
        Phaser.Math.Linear(y1, y2, t)
      );
    }
  }

  tearAt(x, y) {
    if (!this.isInsideImage(x, y)) return;

    this.revealMask.fillStyle(0xffffff, 1);
    this.revealMask.fillCircle(x, y, this.tearRadius);
    this.markCoverageCircle(x, y, this.tearRadius);
    this.markProgress(x, y, this.tearRadius);
  }

  markCoverageCircle(x, y, radius) {
    const minX = Math.max(0, Math.floor((x - radius) / this.edgeCell));
    const maxX = Math.min(this.cols - 1, Math.ceil((x + radius) / this.edgeCell));
    const minY = Math.max(0, Math.floor((y - radius) / this.edgeCell));
    const maxY = Math.min(this.rows - 1, Math.ceil((y + radius) / this.edgeCell));
    const r2 = radius * radius;

    for (let cy = minY; cy <= maxY; cy += 1) {
      for (let cx = minX; cx <= maxX; cx += 1) {
        const px = (cx + 0.5) * this.edgeCell;
        const py = (cy + 0.5) * this.edgeCell;
        const dx = px - x;
        const dy = py - y;
        if (dx * dx + dy * dy <= r2 && this.isInsideImage(px, py)) {
          this.coverage[cy * this.cols + cx] = 1;
        }
      }
    }
  }

  redrawEdge() {
    this.edgeLayer.clear();
    this.edgeLayer.lineStyle(this.edgeCell * 1.7, 0xffffff, 1);
    this.drawBoundary();
    this.edgeLayer.lineStyle(this.edgeCell * 0.85, 0xffffff, 1);
    this.drawBoundary();
    this.edgeLayer.lineStyle(Math.max(1.5, this.edgeCell * 0.34), 0xffffff, 1);
    this.drawBoundary();
  }

  drawBoundary() {
    for (let y = 0; y < this.rows; y += 1) {
      for (let x = 0; x < this.cols; x += 1) {
        if (!this.isCoveredCell(x, y)) continue;

        if (!this.isCoveredCell(x, y - 1)) this.drawNoisySegment(x, y, x + 1, y, x, y, 11);
        if (!this.isCoveredCell(x + 1, y)) this.drawNoisySegment(x + 1, y, x + 1, y + 1, x, y, 23);
        if (!this.isCoveredCell(x, y + 1)) this.drawNoisySegment(x + 1, y + 1, x, y + 1, x, y, 37);
        if (!this.isCoveredCell(x - 1, y)) this.drawNoisySegment(x, y + 1, x, y, x, y, 51);
      }
    }
  }

  drawNoisySegment(ax, ay, bx, by, cellX, cellY, salt) {
    const x1 = ax * this.edgeCell;
    const y1 = ay * this.edgeCell;
    const x2 = bx * this.edgeCell;
    const y2 = by * this.edgeCell;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    const pieces = 3;

    this.edgeLayer.beginPath();
    for (let i = 0; i <= pieces; i += 1) {
      const t = i / pieces;
      const jitter = this.noise(cellX, cellY, salt + i * 17) * this.edgeCell * 0.75;
      const px = Phaser.Math.Linear(x1, x2, t) + nx * jitter;
      const py = Phaser.Math.Linear(y1, y2, t) + ny * jitter;
      if (i === 0) {
        this.edgeLayer.moveTo(px, py);
      } else {
        this.edgeLayer.lineTo(px, py);
      }
    }
    this.edgeLayer.strokePath();
  }

  noise(x, y, salt) {
    const n = Math.sin((x * 127.1 + y * 311.7 + salt * 74.7) * 43758.5453);
    return n - Math.floor(n) - 0.5;
  }

  isCoveredCell(x, y) {
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return false;
    return this.coverage[y * this.cols + x] === 1;
  }

  initProgressGrid() {
    const cols = 36;
    const rows = 27;
    this.sampleGrid = [];
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const sx = this.imageX + ((x + 0.5) / cols) * this.imageW;
        const sy = this.imageY + ((y + 0.5) / rows) * this.imageH;
        if (this.isInsideImage(sx, sy)) {
          this.sampleGrid.push({ x: sx, y: sy, hit: false });
        }
      }
    }
    this.totalSamples = this.sampleGrid.length;
  }

  markProgress(x, y, radius) {
    const r2 = radius * radius;
    for (const sample of this.sampleGrid) {
      if (sample.hit) continue;
      const dx = sample.x - x;
      const dy = sample.y - y;
      if (dx * dx + dy * dy <= r2) {
        sample.hit = true;
        this.revealed += 1;
      }
    }

    const pct = Math.min(100, Math.round((this.revealed / this.totalSamples) * 100));
    this.progressText.setText(`撕开 ${pct}%`);
  }

  isInsideImage(x, y) {
    return x >= this.imageX &&
      y >= this.imageY &&
      x <= this.imageX + this.imageW &&
      y <= this.imageY + this.imageH;
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: window.innerWidth,
  height: window.innerHeight,
  backgroundColor: '#111111',
  scene: [MenuScene, TearScene],
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH
  },
  input: {
    activePointers: 3
  }
});
