# Tim'Radio — 设计规范文档

> 将此文档作为 Claude Code 的 prompt 上下文，用于还原和实现 Tim'Radio 的前端设计。

---

## 1. 设计概述

Tim'Radio 是一个私人 AI 电台应用，风格为**深夜星空感**。整体氛围像在深夜仰望星空时听电台，核心视觉是一个会随音乐节拍收放的粒子烟花效果，代表 AI 正在"说话/播放"。

### 设计关键词
- 深夜、星空、冰蓝、静谧、科幻感
- AI 语音可视化、烟花粒子、呼吸脉冲
- 精致但不花哨，有层次但不杂乱

---

## 2. 色彩系统

```css
:root {
  /* 背景 */
  --bg-primary: #06091a;          /* 深蓝黑，主背景 */
  
  /* 强调色 */
  --accent: #6ec1e4;              /* 冰蓝，主强调 */
  --accent-light: #90d5f0;        /* 浅冰蓝，高亮 */
  --accent-dark: #3a8abf;         /* 深冰蓝，渐变起点 */
  
  /* 文字 */
  --text-primary: #e0eeff;        /* 主文字，近白偏蓝 */
  --text-secondary: #d4e5f7;      /* 次要文字 */
  --text-muted: #4a6a8a;          /* 低调文字（时间、标签等） */
  --text-dim: #2e4a60;            /* 最暗文字（placeholder） */
  
  /* 边框和背景修饰 */
  --border-subtle: rgba(110, 193, 228, 0.18);
  --border-active: rgba(110, 193, 228, 0.4);
  --bg-subtle: rgba(110, 193, 228, 0.04);
  --bg-active: rgba(110, 193, 228, 0.1);
  
  /* 星云色（背景 nebula blobs） */
  --nebula-1: rgba(15, 30, 80, 0.16);
  --nebula-2: rgba(10, 50, 100, 0.10);
  --nebula-3: rgba(20, 40, 90, 0.08);
}
```

---

## 3. 字体

```css
/* 标题字体：衬线，有书卷气 */
font-family: 'Playfair Display', serif;

/* 正文字体：轻盈的无衬线 */
font-family: 'DM Sans', sans-serif;
```

### 字号规范
| 元素 | 字号 | 字重 | 字体 |
|------|------|------|------|
| Logo | 20px | 700 | Playfair Display |
| 歌曲标题 | 22px | 700 | Playfair Display |
| 歌手名 | 13px | 300 | DM Sans |
| 标签（ON AIR / NOW PLAYING / FM） | 10-11px | 400-500 | DM Sans |
| 按钮文字 | 12px | 400 | DM Sans |
| Mood 标签 | 12px | 300 | DM Sans |
| 时间 | 11px | 300 | DM Sans |
| 底部导航 | 10px | 400 | DM Sans |

---

## 4. 背景设计

背景不是纯色，由以下层次叠加：

1. **底色**：`#06091a` 填满
2. **星云光晕**：3-4 个 radialGradient blob，颜色偏深蓝，透明度 8%-16%
3. **星星**：~140 颗随机分布，半径 0.3-1.4px，透明度 12%-62%，带闪烁动画
4. **胶片噪点**：对 Canvas ImageData 添加随机噪点，偏冷色（蓝通道加权 1.3x）

---

## 5. 核心组件

### 5.1 AI 烟花声纹可视化（替代传统头像/封面）

这是页面最核心的视觉元素，位于页面上半部分居中。

**技术实现：单一全屏 Canvas**
- Canvas 覆盖整个页面（position: absolute, inset: 0）
- 星空背景和烟花粒子都在同一个 Canvas 上绘制，无边界
- 烟花效果自然融入星空，像星空中的一次爆炸

**粒子系统参数：**
- 粒子数量：~200
- 每个粒子属性：angle, baseR(20-85), speed(0.3-1.0), size(0.8-3.3), hue(190-230), life, trail[]
- 尾迹长度：5 帧
- 色相范围：190-230（冰蓝到青色）

**节拍模拟：**
- BPM: 1.6
- energy 值 0-1，通过 `energy += (target - energy) * 0.12` 平滑过渡
- 播放时：粒子向外绽放，高能量时触发光晕和射线
- 暂停时：energy → 0.04，粒子收缩到核心附近微弱呼吸

**核心发光：**
- 中心有 radialGradient 光球，半径随 energy 变化（5-14px）
- 外层有更大的柔光（25-75px），透明度随 energy 变化
- 高能量时有 8 条从核心射出的光线

### 5.2 控制按钮

三个按钮（Prev / Pause / Next）统一为**圆角胶囊（pill）样式**，和 Mood 标签完全同风格：

```css
.ctrl-pill {
  padding: 7px 16px;
  border-radius: 20px;
  border: 1px solid rgba(110, 193, 228, 0.18);
  background: rgba(110, 193, 228, 0.04);
  color: #5a90b0;
  font-size: 12px;
  letter-spacing: 0.06em;
}

/* Play/Pause 按钮略微高亮 */
.ctrl-pill.play-pill {
  background: rgba(110, 193, 228, 0.12);
  border-color: rgba(110, 193, 228, 0.4);
  color: #6ec1e4;
}
```

- 图标用内联 SVG，宽高 13px
- Prev 按钮：图标在左，文字在右
- Next 按钮：文字在左，图标在右
- hover 时边框和背景变亮

### 5.3 Mood 标签

标签内容为**真实情绪**（不是音乐风格）：
- Chill / Happy / Melancholy / Lonely / Nostalgic / Dreamy

样式同控制按钮的 pill 风格，选中状态：
```css
.mood-tag.active {
  background: rgba(110, 193, 228, 0.1);
  border-color: rgba(110, 193, 228, 0.4);
  color: #6ec1e4;
}
```

### 5.4 进度条

- 轨道：2px 高，`rgba(110,193,228,0.12)`
- 填充：渐变 `#3a8abf → #6ec1e4`
- 拖动头：8px 圆形，`#6ec1e4`，绝对定位在填充条末端

### 5.5 请求输入框

```css
.request-section {
  background: rgba(110, 193, 228, 0.04);
  border: 1px solid rgba(110, 193, 228, 0.12);
  border-radius: 10px;
  padding: 14px 16px;
}
```
- 左侧：音符 SVG 图标（冰蓝色）
- 中间：输入框，placeholder "告诉 Tim 你想听什么…"
- 右侧：发送箭头 SVG

### 5.6 底部导航

三栏：Player / Queue / Profile
- 未选中：`#2e4a60`
- 选中：`#6ec1e4`
- 图标用内联 SVG（vinyl、list、user），20px
- 文字 10px，letter-spacing: 0.1em

### 5.7 Header

- 左：Logo `Tim'Radio`（Radio 为斜体冰蓝色）
- 中：ON AIR + 呼吸闪烁的圆点
- 右：FM 108.0（暗色）

---

## 6. 动画规范

| 动画 | 类型 | 参数 |
|------|------|------|
| ON AIR 圆点 | CSS | scale 0.85-1, opacity 0.35-1, 1.8s ease-in-out infinite |
| 星星闪烁 | Canvas | 每颗星独立 sin 函数，频率 0.5-2.5 |
| 粒子脉冲 | Canvas requestAnimationFrame | 60fps，energy 平滑过渡 |
| 按钮 hover | CSS transition | all 0.2s |
| 按钮 active | CSS transform | scale(0.95) |

---

## 7. 页面布局（从上到下）

1. **Header**（Logo + ON AIR + FM）— 顶部固定
2. **星空+烟花区**（约 230px 高度的留白，Canvas 在下面渲染）
3. **歌曲信息**（NOW PLAYING + 标题 + 歌手）— 居中
4. **分隔线**（渐变线）
5. **进度条 + 时间**
6. **控制按钮**（Prev / Pause / Next）
7. **Mood 标签**
8. **请求输入框**
9. **底部导航**（Player / Queue / Profile）— 底部固定

---

## 8. 技术建议

### 如果用 React + Tailwind
- Canvas 渲染用 useRef + useEffect + requestAnimationFrame
- 粒子系统封装为自定义 hook `useFireworkVisualizer(playing, energy)`
- 颜色变量可以用 Tailwind 自定义主题或 CSS variables
- Mood 标签和控制按钮可以共用一个 `PillButton` 组件

### 如果用 Vue
- Canvas 逻辑放在 onMounted + watchEffect 中
- 粒子系统可以用 composable 封装

### 如果用原生 HTML/CSS/JS
- 参考附带的 `tim-radio-reference.html` 文件，可直接运行

---

## 9. 注意事项

- Canvas 必须覆盖整个页面，烟花和星空在同一层，不能有可见的矩形边界
- 所有按钮（控制 + Mood）必须是同一套视觉语言（pill 胶囊样式）
- 暂停状态下粒子要缓慢收缩而非突然消失
- 背景星星要有独立的闪烁节奏，不能全部同步
