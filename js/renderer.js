'use strict';

/**
 * ============================================================================
 * BattlefieldRenderer: 현대전 양면 도시 고속도로 · 중앙 사령부 · 병과/적 기갑 렌더링
 * ============================================================================
 */
class BattlefieldRenderer {
  constructor() {
    this.buildings = [
      { x: 18, w: 48, h: 68, lit: '#38bdf8' },
      { x: 74, w: 38, h: 52, lit: '#fbbf24' },
      { x: 120, w: 62, h: 82, lit: '#93c5fd' },
      { x: 192, w: 46, h: 58, lit: '#fde68a' },
      { x: 248, w: 70, h: 88, lit: '#38bdf8' },
      { x: 328, w: 44, h: 62, lit: '#f59e0b' },
      { x: 382, w: 58, h: 74, lit: '#7dd3fc' },
      { x: 452, w: 52, h: 66, lit: '#fbbf24' },
      { x: 512, w: 40, h: 56, lit: '#38bdf8' },
      { x: 730, w: 42, h: 58, lit: '#38bdf8' },
      { x: 782, w: 56, h: 72, lit: '#fde68a' },
      { x: 848, w: 66, h: 86, lit: '#7dd3fc' },
      { x: 924, w: 44, h: 60, lit: '#f59e0b' },
      { x: 978, w: 64, h: 80, lit: '#38bdf8' },
      { x: 1052, w: 50, h: 64, lit: '#fbbf24' },
      { x: 1112, w: 58, h: 76, lit: '#93c5fd' },
      { x: 1180, w: 46, h: 54, lit: '#38bdf8' },
      { x: 1232, w: 42, h: 66, lit: '#fde68a' }
    ];
  }

  render(game) {
    const ctx = game.ctx;
    const C = CONFIG.CANVAS;
    const vw = game.viewW || C.width;
    const vh = game.viewH || C.height;
    const dpr = game.dpr || 1;
    const sx = vw / C.width;
    const sy = vh / C.height;
    const uScale = clamp(Math.min(sx * 1.65, sy * 0.95), 0.52, 1.04);
    const nowSec = performance.now() * 0.001;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);

    this.renderCitySkyline(ctx, sx, sy, vw, nowSec);
    this.renderHighways(ctx, sx, sy, vw, vh, nowSec);
    this.renderDefenseGrids(ctx, game, sx, sy, uScale, vw);
    this.renderRoadEntryZones(ctx, game, sx, sy, uScale, vw, nowSec);
    this.renderCityHQ(ctx, game, sx, sy, uScale, vw, nowSec);

    // 아군 병력 렌더링
    for (const hero of game.heroes) {
      this.renderHero(ctx, game, hero, sx, sy, uScale, nowSec);
    }

    // 적군 병기 렌더링
    for (const enemy of game.enemies) {
      this.renderEnemy(ctx, game, enemy, sx, sy, uScale, nowSec);
    }

    // 투사체 (예광탄, 로켓, 저격 레이저, 나노 드론 힐)
    this.renderProjectiles(ctx, game.projectiles, sx, sy, uScale);

    // 이펙트 및 플로팅 텍스트
    this.renderEffects(ctx, game.effects, game.floatingTexts, sx, sy, uScale);

    // 보스 경고 배너
    this.renderBossBanner(ctx, game, vw);
  }

  renderCitySkyline(ctx, sx, sy, vw, nowSec) {
    const vLaneTop = CONFIG.CANVAS.laneTopY * sy;

    // 야간 도시 하늘 그라데이션
    const skyGrad = ctx.createLinearGradient(0, 0, 0, vLaneTop);
    skyGrad.addColorStop(0, '#050b16');
    skyGrad.addColorStop(0.55, '#0d1a30');
    skyGrad.addColorStop(1, '#172945');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, vw, vLaneTop);

    // 대공 서치라이트 빔
    const beamAngle1 = Math.sin(nowSec * 0.55) * 0.25;
    const beamAngle2 = Math.cos(nowSec * 0.48) * 0.25;
    this.drawSearchlight(ctx, 290 * sx, vLaneTop, beamAngle1, vLaneTop * 1.15);
    this.drawSearchlight(ctx, 990 * sx, vLaneTop, beamAngle2, vLaneTop * 1.15);

    // 현대 도시 마천루 실루엣 및 불빛 창문
    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      const bx = b.x * sx;
      const bw = b.w * sx;
      const bh = b.h * sy;
      const by = vLaneTop - bh;

      ctx.fillStyle = i % 2 === 0 ? '#0d1626' : '#111d32';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, bw, bh);

      // 창문 불빛
      const cols = Math.max(2, Math.floor(b.w / 12));
      const rows = Math.max(2, Math.floor(b.h / 16));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if ((i + r * 3 + c * 5) % 3 === 0) continue;
          ctx.fillStyle = (r + c + i) % 5 === 0 ? b.lit : 'rgba(148, 163, 184, 0.24)';
          ctx.globalAlpha = 0.55;
          ctx.fillRect(
            bx + (c + 0.3) * (bw / cols),
            by + (r + 0.3) * (bh / rows),
            Math.max(1.5, bw / cols * 0.45),
            Math.max(1.5, bh / rows * 0.4)
          );
        }
      }
      ctx.globalAlpha = 1;

      // 고층 빌딩 항공 장애등
      if (b.h >= 74) {
        const blink = 0.45 + 0.55 * Math.sin(nowSec * 3.2 + i);
        ctx.fillStyle = `rgba(239, 68, 68, ${blink.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(bx + bw * 0.5, by - 2 * sy, Math.max(1.5, 2.4 * sx), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawSearchlight(ctx, x, y, angle, length) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const grad = ctx.createLinearGradient(0, 0, 0, -length);
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(-length * 0.24, -length);
    ctx.lineTo(length * 0.24, -length);
    ctx.lineTo(4, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  renderHighways(ctx, sx, sy, vw, vh, nowSec) {
    const C = CONFIG.CANVAS;
    const vLaneTop = C.laneTopY * sy;
    const vLaneH = C.laneHeight * sy;

    // 도심 아스팔트 기반 지면
    ctx.fillStyle = '#111824';
    ctx.fillRect(0, vLaneTop, vw, vh - vLaneTop);

    // 3개 고속도로 차선
    for (let r = 0; r < C.lanes; r++) {
      const y = vLaneTop + r * vLaneH;
      const padY = Math.max(2, 5 * sy);

      // 아스팔트 노면
      ctx.fillStyle = r % 2 === 0 ? '#1b2432' : '#17202d';
      ctx.fillRect(0, y + padY, vw, vLaneH - padY * 2);

      // 콘크리트 방호벽 경계선
      ctx.fillStyle = '#2d3b4e';
      ctx.fillRect(0, y + padY, vw, Math.max(1.5, 2.5 * sy));
      ctx.fillRect(0, y + vLaneH - padY - Math.max(1.5, 2.5 * sy), vw, Math.max(1.5, 2.5 * sy));

      // 중앙 황색 점선 (서부 도로 / 동부 도로)
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.28)';
      ctx.lineWidth = Math.max(1.2, 2 * sy);
      ctx.setLineDash([12 * sx, 10 * sx]);
      ctx.beginPath();
      ctx.moveTo(10 * sx, y + vLaneH * 0.5);
      ctx.lineTo(C.hqLeftX * sx, y + vLaneH * 0.5);
      ctx.moveTo(C.hqRightX * sx, y + vLaneH * 0.5);
      ctx.lineTo(vw - 10 * sx, y + vLaneH * 0.5);
      ctx.stroke();
      ctx.setLineDash([]);

      // 진행 방향 쉐브론 화살표 (서부: >>>, 동부: <<<)
      const shift = (nowSec * 22) % 28;
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.26)';
      ctx.lineWidth = Math.max(1.2, 1.8 * sy);
      for (let i = 0; i < 3; i++) {
        // 서부 진입 화살표 (오른쪽 방향)
        const wx = (36 + i * 28 + shift) * sx;
        const cy = y + vLaneH * 0.5;
        ctx.beginPath();
        ctx.moveTo(wx - 5 * sx, cy - 8 * sy);
        ctx.lineTo(wx + 4 * sx, cy);
        ctx.lineTo(wx - 5 * sx, cy + 8 * sy);
        ctx.stroke();

        // 동부 진입 화살표 (왼쪽 방향)
        const ex = (1244 - i * 28 - shift) * sx;
        ctx.beginPath();
        ctx.moveTo(ex + 5 * sx, cy - 8 * sy);
        ctx.lineTo(ex - 4 * sx, cy);
        ctx.lineTo(ex + 5 * sx, cy + 8 * sy);
        ctx.stroke();
      }
    }
  }

  renderDefenseGrids(ctx, game, sx, sy, uScale, vw) {
    const C = CONFIG.CANVAS;
    for (let r = 0; r < C.lanes; r++) {
      for (let c = 0; c < C.cols; c++) {
        const rect = getTileRect(r, c);
        const tx = rect.x * sx;
        const ty = rect.y * sy;
        const tw = rect.w * sx;
        const th = rect.h * sy;
        const padX = Math.max(1.5, 4 * sx);
        const padY = Math.max(2, 7 * sy);
        const isFront = isFrontlineCol(c);
        const occupied = Boolean(game.getHeroAt(r, c));

        if (game.retreatMode && occupied) {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.2)';
          ctx.fillRect(tx + padX, ty + padY, tw - padX * 2, th - padY * 2);
        } else if (game.selectedHeroId && !occupied) {
          ctx.fillStyle = isFront ? 'rgba(56, 189, 248, 0.08)' : 'rgba(34, 197, 94, 0.07)';
          ctx.fillRect(tx + padX, ty + padY, tw - padX * 2, th - padY * 2);
        }

        ctx.strokeStyle = isFront ? 'rgba(56, 189, 248, 0.3)' : 'rgba(34, 197, 94, 0.26)';
        ctx.lineWidth = 1;
        ctx.strokeRect(tx + padX, ty + padY, tw - padX * 2, th - padY * 2);

        // 호버 타일 + 사거리 미리보기
        if (game.hoverTile && game.hoverTile.lane === r && game.hoverTile.col === c) {
          if (game.retreatMode && occupied) {
            ctx.fillStyle = 'rgba(239, 68, 68, 0.34)';
            ctx.fillRect(tx + padX, ty + padY, tw - padX * 2, th - padY * 2);
          } else if (game.selectedHeroId && !occupied) {
            ctx.fillStyle = 'rgba(251, 191, 36, 0.24)';
            ctx.fillRect(tx + padX, ty + padY, tw - padX * 2, th - padY * 2);

            const center = getTileCenter(r, c);
            const previewStats = game.computeHeroBaseStats(game.selectedHeroId);
            ctx.beginPath();
            ctx.ellipse(
              center.x * sx,
              center.y * sy,
              previewStats.range * sx,
              previewStats.range * sy,
              0,
              0,
              Math.PI * 2
            );
            ctx.fillStyle = 'rgba(56, 189, 248, 0.09)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        }
      }
    }

    // 좌·우 방어 구역 전술 라벨
    const compact = vw < 700;
    const fontPx = Math.max(9, Math.round(11 * uScale));
    ctx.font = `bold ${fontPx}px "Malgun Gothic", sans-serif`;
    ctx.textAlign = 'center';
    const labelY = Math.max(12, C.laneTopY * sy - 8);

    ctx.fillStyle = 'rgba(125, 211, 252, 0.8)';
    ctx.fillText(compact ? '◀ 서부 전선' : '◀ 서부 전열 (방패·대전차)', (C.westGridStartX + C.colWidth) * sx, labelY);
    ctx.fillStyle = 'rgba(134, 239, 172, 0.78)';
    ctx.fillText(compact ? '서부 후열' : '서부 후열 (저격·의무)', (C.westGridStartX + C.colWidth * 3) * sx, labelY);

    ctx.fillStyle = 'rgba(134, 239, 172, 0.78)';
    ctx.fillText(compact ? '동부 후열' : '동부 후열 (저격·의무)', (C.eastGridStartX + C.colWidth) * sx, labelY);
    ctx.fillStyle = 'rgba(125, 211, 252, 0.8)';
    ctx.fillText(compact ? '동부 전선 ▶' : '동부 전열 (방패·대전차) ▶', (C.eastGridStartX + C.colWidth * 3) * sx, labelY);
  }

  renderRoadEntryZones(ctx, game, sx, sy, uScale, vw, nowSec) {
    const C = CONFIG.CANVAS;
    const vLaneTop = C.laneTopY * sy;
    const totalH = C.lanes * C.laneHeight * sy;

    const westActive = game.enemies.some((e) => e.side === 'west') ||
      (game.phase === 'combat' && game.spawnQueue.some((q) => q.side === 'west'));
    const eastActive = game.enemies.some((e) => e.side === 'east') ||
      (game.phase === 'combat' && game.spawnQueue.some((q) => q.side === 'east'));

    const pulse = 0.55 + 0.45 * Math.sin(nowSec * 5.2);

    // 서부 고속도로 진입 경계
    const westGrad = ctx.createLinearGradient(0, 0, 110 * sx, 0);
    westGrad.addColorStop(0, westActive ? `rgba(220, 38, 38, ${(0.36 * pulse).toFixed(2)})` : 'rgba(15, 23, 42, 0.55)');
    westGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = westGrad;
    ctx.fillRect(0, vLaneTop, 110 * sx, totalH);

    // 동부 고속도로 진입 경계
    const eastGrad = ctx.createLinearGradient(vw, 0, vw - 110 * sx, 0);
    eastGrad.addColorStop(0, eastActive ? `rgba(220, 38, 38, ${(0.36 * pulse).toFixed(2)})` : 'rgba(15, 23, 42, 0.55)');
    eastGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = eastGrad;
    ctx.fillRect(vw - 110 * sx, vLaneTop, 110 * sx, totalH);

    // 도로 표지판 (WEST / EAST)
    const signFont = Math.max(9, Math.round(11 * uScale));
    ctx.font = `800 ${signFont}px "Malgun Gothic", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    this.drawHighwaySign(ctx, 56 * sx, 34 * sy, westActive ? '⚠️ 서부 진입로' : '서부 도로', westActive, uScale);
    this.drawHighwaySign(ctx, vw - 56 * sx, 34 * sy, eastActive ? '동부 진입로 ⚠️' : '동부 도로', eastActive, uScale);
  }

  drawHighwaySign(ctx, x, y, text, alert, uScale) {
    const w = Math.max(66, 98 * uScale);
    const h = Math.max(18, 24 * uScale);
    ctx.fillStyle = alert ? 'rgba(153, 27, 27, 0.9)' : 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = alert ? '#f87171' : '#334155';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(x - w * 0.5, y - h * 0.5, w, h, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = alert ? '#fef2f2' : '#94a3b8';
    ctx.fillText(text, x, y + 0.5);
  }

  renderCityHQ(ctx, game, sx, sy, uScale, vw, nowSec) {
    const C = CONFIG.CANVAS;
    const x = C.hqLeftX * sx;
    const w = (C.hqRightX - C.hqLeftX) * sx;
    const topY = (C.laneTopY - 26) * sy;
    const h = (C.lanes * C.laneHeight + 36) * sy;
    const cx = C.hqCenterX * sx;
    const cy = topY + h * 0.5;

    // 중앙 사령부 외벽 (강화 콘크리트 + 철강 장갑)
    const grad = ctx.createLinearGradient(x, topY, x + w, topY);
    grad.addColorStop(0, '#172336');
    grad.addColorStop(0.5, '#253854');
    grad.addColorStop(1, '#172336');
    ctx.fillStyle = grad;
    ctx.fillRect(x, topY, w, h);

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = Math.max(1.5, 2.2 * uScale);
    ctx.strokeRect(x, topY, w, h);

    // 좌·우 방호 바리케이드 (모래주머니 & 철조망/장갑판)
    const barW = Math.max(5, 8 * sx);
    ctx.fillStyle = '#475569';
    ctx.fillRect(x - barW * 0.4, topY + 14 * sy, barW, h - 28 * sy);
    ctx.fillRect(x + w - barW * 0.6, topY + 14 * sy, barW, h - 28 * sy);

    // 경고 사선 스트라이프 (좌/우 방어선)
    ctx.fillStyle = '#facc15';
    for (let i = 0; i < 6; i++) {
      const syPos = topY + (24 + i * 56) * sy;
      ctx.fillRect(x - barW * 0.4, syPos, barW, 8 * sy);
      ctx.fillRect(x + w - barW * 0.6, syPos, barW, 8 * sy);
    }

    // 사령부 본관 타워 실루엣
    const towerW = w * 0.68;
    const towerH = h * 0.66;
    const tx = cx - towerW * 0.5;
    const ty = cy - towerH * 0.52;
    ctx.fillStyle = '#0f1c2e';
    ctx.fillRect(tx, ty, towerW, towerH);
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(tx, ty, towerW, towerH);

    // 사령부 창문 (체력에 따라 색상 변화)
    const hpRatio = game.baseHp / Math.max(1, game.baseMaxHp);
    const winColor = hpRatio > 0.5 ? '#38bdf8' : hpRatio > 0.25 ? '#f59e0b' : '#ef4444';
    ctx.fillStyle = winColor;
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 4; c++) {
        ctx.globalAlpha = (r + c) % 3 === 0 ? 0.45 : 0.85;
        ctx.fillRect(
          tx + (c + 0.22) * (towerW / 4),
          ty + (r + 0.25) * (towerH / 5),
          towerW / 4 * 0.55,
          towerH / 5 * 0.42
        );
      }
    }
    ctx.globalAlpha = 1;

    // 옥상 레이더 디시 및 회전 스캔 빔
    const radarX = cx;
    const radarY = topY - 12 * sy;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2 * uScale;
    ctx.beginPath();
    ctx.moveTo(cx, topY);
    ctx.lineTo(radarX, radarY);
    ctx.stroke();

    const radarR = Math.max(12, 22 * uScale);
    const sweep = nowSec * 2.4;
    ctx.beginPath();
    ctx.arc(radarX, radarY, radarR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(radarX, radarY);
    ctx.arc(radarX, radarY, radarR, sweep, sweep + 0.65);
    ctx.closePath();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.26)';
    ctx.fill();

    // 사령부 라벨 & 내구도 바
    ctx.fillStyle = '#09111e';
    ctx.fillRect(tx + 4, cy + towerH * 0.22, towerW - 8, 22 * sy);
    ctx.font = `800 ${Math.max(9, Math.round(11.5 * uScale))}px "Malgun Gothic", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fde047';
    ctx.fillText(vw < 640 ? `HQ Lv.${game.levels.base}` : `도시 사령부 Lv.${game.levels.base}`, cx, cy + towerH * 0.22 + 11 * sy);

    // HQ 미니 체력바
    const barTotalW = towerW - 10;
    const barH = Math.max(5, 7 * sy);
    const barY = ty + towerH + 10 * sy;
    ctx.fillStyle = '#080e18';
    ctx.fillRect(cx - barTotalW * 0.5, barY, barTotalW, barH);
    ctx.fillStyle = winColor;
    ctx.fillRect(cx - barTotalW * 0.5, barY, barTotalW * clamp(hpRatio, 0, 1), barH);

    // 능동방어막(APS 무적) 활성화 시 에너지 돔
    if (game.potionBuffs && game.potionBuffs.invincibleTimer > 0) {
      ctx.save();
      ctx.strokeStyle = '#facc15';
      ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
      ctx.lineWidth = 3 * uScale;
      ctx.beginPath();
      ctx.roundRect(x - 6, topY - 6, w + 12, h + 12, 14);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  renderHero(ctx, game, hero, sx, sy, uScale, nowSec) {
    const px = hero.x * sx;
    const py = hero.y * sy;
    const lv = game.levels[hero.type] || 1;
    const tier = lv >= 75 ? 3 : lv >= 50 ? 2 : lv >= 25 ? 1 : 0;
    const swing = hero.attackAnim > 0 ? Math.sin((hero.attackAnim / 0.24) * Math.PI) : 0;
    const facing = hero.facing || (hero.side === 'west' ? -1 : 1);

    ctx.save();
    ctx.translate(px, py);
    ctx.scale(uScale, uScale);

    // 그림자
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 24, 18, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // 레벨 진화 오라 (Lv.50+)
    if (tier >= 2) {
      ctx.strokeStyle = tier >= 3 ? '#facc15' : hero.color;
      ctx.globalAlpha = 0.4 + 0.2 * Math.sin(nowSec * 4);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 20, 22, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 반응장갑 방벽 버프 링
    if (hero.shieldBuffTimer > 0) {
      ctx.strokeStyle = '#38bdf8';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 특수 장식/오라 (뒷배경 오라)
    const cfg = CONFIG.HEROES[hero.type] || {};
    const accessory = hero.accessory || cfg.accessory || 'none';
    this.drawCharacterAccessory(ctx, accessory, 22, nowSec, 'back');

    // 병과 본체 (커스텀 이미지 우선, 좌우 방향 반영)
    const customImg = game.customizer ? game.customizer.getCustomImage('hero', hero.type) : null;
    ctx.save();
    ctx.scale(facing, 1);
    if (customImg) {
      const bob = Math.sin(nowSec * 4.5) * 1.4;
      const drawSize = 54;
      ctx.drawImage(customImg, -drawSize * 0.5 + swing * 4, -drawSize * 0.54 + bob, drawSize, drawSize);
    } else {
      this.drawModernHeroBody(ctx, hero.visualType || cfg.visualType || hero.type, tier, nowSec, swing, hero.color);
    }
    ctx.restore();

    this.drawCharacterAccessory(ctx, accessory, 22, nowSec, 'front');

    // 상단 체력바
    const hpW = 42;
    const hpH = 5.5;
    const hpRatio = clamp(hero.hp / Math.max(1, hero.maxHp), 0, 1);
    ctx.fillStyle = '#09101c';
    ctx.fillRect(-hpW / 2, -36, hpW, hpH);
    ctx.fillStyle = hpRatio > 0.5 ? '#22c55e' : hpRatio > 0.25 ? '#f59e0b' : '#ef4444';
    ctx.fillRect(-hpW / 2, -36, hpW * hpRatio, hpH);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-hpW / 2, -36, hpW, hpH);

    // 저지 표시 & 레벨 뱃지
    const load = game.getHeroCurrentBlockLoad(hero.uid);
    const cap = game.getHeroBlockCapacity(hero);
    ctx.font = 'bold 9.5px "Malgun Gothic", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde047';
    ctx.fillText(`Lv.${lv}`, -12, -41);
    if (cap >= 2) {
      ctx.fillStyle = load >= cap ? '#f87171' : '#7dd3fc';
      ctx.fillText(`🛡${load}/${cap}`, 15, -41);
    }

    ctx.restore();
  }

  drawCharacterAccessory(ctx, accessory, radius, nowSec, layer) {
    if (!accessory || accessory === 'none') return;
    ctx.save();
    if (layer === 'back') {
      if (accessory === 'fireAura') {
        const pulse = 1 + 0.08 * Math.sin(nowSec * 8);
        const grad = ctx.createRadialGradient(0, 0, radius * 0.3, 0, 0, radius * 1.45 * pulse);
        grad.addColorStop(0, 'rgba(249, 115, 22, 0.45)');
        grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 1.45 * pulse, 0, Math.PI * 2);
        ctx.fill();
      } else if (accessory === 'empAura') {
        const pulse = 1 + 0.07 * Math.cos(nowSec * 7);
        const grad = ctx.createRadialGradient(0, 0, radius * 0.3, 0, 0, radius * 1.45 * pulse);
        grad.addColorStop(0, 'rgba(56, 189, 248, 0.45)');
        grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 1.45 * pulse, 0, Math.PI * 2);
        ctx.fill();
      } else if (accessory === 'radar') {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, radius + 7, nowSec * 1.6, nowSec * 1.6 + Math.PI * 1.7);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    } else if (layer === 'front') {
      if (accessory === 'crown') {
        const cy = -radius - 6;
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-9, cy + 5);
        ctx.lineTo(-11, cy - 4);
        ctx.lineTo(-4, cy);
        ctx.lineTo(0, cy - 7);
        ctx.lineTo(4, cy);
        ctx.lineTo(11, cy - 4);
        ctx.lineTo(9, cy + 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (accessory === 'halo') {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(0, -radius - 5, 13, 4.2, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawModernHeroBody(ctx, type, tier, nowSec, swing, accentColor = null) {
    const bob = Math.sin(nowSec * 4.5) * 1.4;
    ctx.translate(0, bob);

    if (type === 'vanguard') {
      // 기갑방패병 (방탄 헬멧 + 대형 방패 + 산탄총)
      ctx.fillStyle = tier >= 2 ? '#1e3a8a' : '#1e293b';
      ctx.fillRect(-10, -4, 18, 22);
      // 방탄 헬멧 + 전술 바이저
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(-1, -13, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = tier >= 2 ? '#38bdf8' : '#7dd3fc';
      ctx.fillRect(1, -16, 9, 4.5);

      // 산탄총 (사격 반동)
      ctx.fillStyle = '#475569';
      ctx.fillRect(4 - swing * 3, 1, 14, 4);

      // 전방 대형 방탄/에너지 방패
      ctx.fillStyle = tier >= 2 ? 'rgba(56, 189, 248, 0.72)' : '#0ea5e9';
      ctx.strokeStyle = tier >= 3 ? '#facc15' : '#e0f2fe';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(9 + swing * 2, -16, 9, 34, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(11 + swing * 2, -11, 5, 5);

      // 3티어 어깨 기관포
      if (tier >= 3) {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-14, -18, 11, 5);
      }
    } else if (type === 'antitank') {
      // 대전차병 (전투복 + 어깨 로켓 런처/ATGM)
      ctx.fillStyle = tier >= 2 ? '#7c2d12' : '#3f3f46';
      ctx.fillRect(-10, -4, 19, 22);
      ctx.fillStyle = '#52525b';
      ctx.beginPath();
      ctx.arc(-1, -13, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(1, -15, 8, 4);

      // 어깨 대전차 로켓포
      ctx.save();
      ctx.translate(-swing * 4, -7);
      ctx.fillStyle = tier >= 2 ? '#ea580c' : '#65a30d';
      ctx.fillRect(-16, -4, 34, 8);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-18, -5, 5, 10);
      ctx.fillStyle = tier >= 3 ? '#38bdf8' : '#f97316';
      ctx.fillRect(16, -5, 5, 10);
      if (swing > 0.25) {
        // 후폭풍 & 발사 화염
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(24, 0, 7 * swing, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(251, 146, 60, 0.7)';
        ctx.beginPath();
        ctx.arc(-22, 0, 6 * swing, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (type === 'sniper') {
      // 특임저격수 (위장 후드 + 대물 저격총 + 레이저 조준)
      ctx.fillStyle = tier >= 2 ? '#14532d' : '#1f2937';
      ctx.fillRect(-9, -3, 17, 21);
      ctx.fillStyle = '#166534';
      ctx.beginPath();
      ctx.arc(-1, -13, 9.5, 0, Math.PI * 2);
      ctx.fill();
      // 야간투시경(NVG)
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(3, -16, 6, 3.5);

      // 대물 저격총 / 레일건
      ctx.fillStyle = tier >= 2 ? '#0ea5e9' : '#334155';
      ctx.fillRect(-6 - swing * 4, -2, 32, 4.2);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(4 - swing * 4, -6, 9, 3); // 스코프
      if (swing > 0.2) {
        ctx.fillStyle = tier >= 2 ? '#38bdf8' : '#fde047';
        ctx.beginPath();
        ctx.arc(28, 0, 5.5 * swing, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // 의무드론병 (백색 의무 헬멧 + 적십자 + 부유 수리 드론)
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-9, -3, 18, 21);
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, -13, 9.5, 0, Math.PI * 2);
      ctx.fill();
      // 전술 의무 십자 마크
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-2, -17, 4, 8);
      ctx.fillRect(-4, -15, 8, 4);

      // 부유 나노 수리 드론
      const droneY = -26 + Math.sin(nowSec * 6.5) * 3;
      const droneX = 10 + Math.cos(nowSec * 3.5) * 4;
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(droneX, droneY, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(droneX - 8, droneY - 3);
      ctx.lineTo(droneX + 8, droneY - 3);
      ctx.stroke();

      if (tier >= 2) {
        const droneX2 = -12 - Math.cos(nowSec * 3.5) * 4;
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(droneX2, droneY + 2, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  renderEnemy(ctx, game, enemy, sx, sy, uScale, nowSec) {
    const px = enemy.x * sx;
    const py = enemy.y * sy;
    const swing = enemy.attackAnim > 0 ? Math.sin((enemy.attackAnim / 0.24) * Math.PI) : 0;
    const dir = enemy.dir || (enemy.side === 'west' ? 1 : -1);
    const cfg = CONFIG.ENEMIES[enemy.type] || {};
    const accessory = enemy.accessory || cfg.accessory || 'none';
    const customImg = game && game.customizer ? game.customizer.getCustomImage('enemy', enemy.type) : null;

    ctx.save();
    ctx.translate(px, py);
    ctx.scale(uScale, uScale);

    // 그림자
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(0, enemy.radius * 0.85, enemy.radius * 0.9, enemy.radius * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();

    this.drawCharacterAccessory(ctx, accessory, enemy.radius, nowSec, 'back');

    // 본체 (커스텀 그림 우선, 진행 방향 반영)
    ctx.save();
    ctx.scale(dir, 1);
    if (customImg) {
      const bob = Math.sin(nowSec * 6 + (enemy.uid || 0)) * 1.6;
      const drawSize = Math.max(36, enemy.radius * 2.55);
      ctx.drawImage(customImg, -drawSize * 0.5 + swing * 4, -drawSize * 0.54 + bob, drawSize, drawSize);
    } else {
      this.drawModernEnemyBody(
        ctx,
        { ...enemy, type: enemy.visualType || cfg.visualType || enemy.type },
        nowSec,
        swing
      );
    }
    ctx.restore();

    this.drawCharacterAccessory(ctx, accessory, enemy.radius, nowSec, 'front');

    // EMP 기절 / 둔화 상태 표시
    if (enemy.stunTimer > 0) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, enemy.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText('⚡EMP', 0, -enemy.radius - 16);
    } else if (enemy.slowTimer > 0) {
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, enemy.radius + 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 체력바
    const hpW = enemy.isBoss ? 68 : 38;
    const hpH = enemy.isBoss ? 7 : 5;
    const hpY = -enemy.radius - 11;
    const hpRatio = clamp(enemy.hp / Math.max(1, enemy.maxHp), 0, 1);
    ctx.fillStyle = '#090e18';
    ctx.fillRect(-hpW / 2, hpY, hpW, hpH);
    ctx.fillStyle = enemy.isBoss ? '#f97316' : '#ef4444';
    ctx.fillRect(-hpW / 2, hpY, hpW * hpRatio, hpH);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-hpW / 2, hpY, hpW, hpH);

    // 원거리 장갑 저항 아이콘 (35% 이상)
    if (enemy.rangedResist >= 0.35) {
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(`🛡${Math.round(enemy.rangedResist * 100)}%`, 0, hpY - 4);
    }

    ctx.restore();
  }

  drawModernEnemyBody(ctx, enemy, nowSec, swing) {
    const id = enemy.type;
    const bob = Math.sin(nowSec * 7 + (enemy.uid || 0)) * 1.5;

    if (id === 'militia' || id === 'rpg_trooper' || id === 'specops') {
      ctx.translate(0, bob);
      const bodyColor = id === 'specops' ? '#18181b' : id === 'rpg_trooper' ? '#475569' : '#365314';
      const visorColor = id === 'specops' ? '#fb7185' : id === 'rpg_trooper' ? '#facc15' : '#ef4444';
      ctx.fillStyle = bodyColor;
      ctx.fillRect(-9, -4, 17, 20);
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(0, -11, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = visorColor;
      ctx.fillRect(2, -13, 7, 3.5);
      // 화기
      ctx.fillStyle = id === 'rpg_trooper' ? '#65a30d' : '#94a3b8';
      ctx.fillRect(0, -2, id === 'rpg_trooper' ? 20 : 16, id === 'rpg_trooper' ? 5 : 3.5);
      if (swing > 0.25) {
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(19, 0, 5 * swing, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    if (id === 'drone') {
      const hover = Math.sin(nowSec * 11 + (enemy.uid || 0)) * 4;
      ctx.translate(0, hover - 8);
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-12, -5, 24, 10, 4);
      ctx.fill();
      ctx.stroke();
      // 회전 프로펠러
      const propW = 6 + Math.abs(Math.sin(nowSec * 30)) * 8;
      ctx.strokeStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(-12 - propW * 0.5, -9);
      ctx.lineTo(-12 + propW * 0.5, -9);
      ctx.moveTo(12 - propW * 0.5, -9);
      ctx.lineTo(12 + propW * 0.5, -9);
      ctx.stroke();
      // 적색 자폭 센서
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(8, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (id === 'humvee' || id === 'apc' || id === 'artillery') {
      const w = id === 'apc' ? 44 : 38;
      const h = id === 'apc' ? 20 : 17;
      ctx.fillStyle = id === 'apc' ? '#581c87' : id === 'artillery' ? '#4c1d95' : '#78350f';
      ctx.strokeStyle = enemy.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-w * 0.5, -h * 0.6, w, h, 4);
      ctx.fill();
      ctx.stroke();

      // 전면 방탄 유리
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(w * 0.16, -h * 0.45, w * 0.25, h * 0.42);

      // 상단 무장 (로켓포 / 기관포)
      if (id === 'artillery') {
        ctx.save();
        ctx.translate(-6, -12);
        ctx.rotate(-0.35);
        ctx.fillStyle = '#c084fc';
        ctx.fillRect(-10, -5, 22, 9);
        ctx.restore();
      } else {
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(2, -h * 0.78, 16, 4);
      }

      // 바퀴
      ctx.fillStyle = '#0f172a';
      const wheelCount = id === 'apc' ? 3 : 2;
      for (let i = 0; i < wheelCount; i++) {
        const wx = -w * 0.34 + i * (w * 0.68 / Math.max(1, wheelCount - 1));
        ctx.beginPath();
        ctx.arc(wx, h * 0.45, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#64748b';
        ctx.stroke();
      }
      return;
    }

    if (id === 'mbt') {
      // 주력 중전차 (MBT)
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.roundRect(-24, 2, 48, 13, 6);
      ctx.fill();
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-22, -10, 44, 15, 3);
      ctx.fill();
      ctx.stroke();
      // 포탑 & 주포
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.roundRect(-12, -20, 24, 12, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(10 - swing * 4, -16, 22, 4.5);
      return;
    }

    // 5대 현대전 보스 병기
    if (id === 'boss_gunship') {
      const hover = Math.sin(nowSec * 5) * 4;
      ctx.translate(0, hover - 8);
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 32, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 꼬리 날개
      ctx.fillStyle = '#164e63';
      ctx.fillRect(-38, -6, 16, 6);
      ctx.fillRect(-40, -14, 5, 14);
      // 조종석 캐노피
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.ellipse(16, -2, 10, 6, 0.2, 0, Math.PI * 2);
      ctx.fill();
      // 메인 로터 회전
      const rSpan = 22 + Math.abs(Math.sin(nowSec * 28)) * 22;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-rSpan, -18);
      ctx.lineTo(rSpan, -18);
      ctx.stroke();
      return;
    }

    // 지상 대형 보스 기갑 (타이탄, 하이브, 인페르노, 오메가 레일전차)
    const hullColor =
      id === 'boss_juggernaut'
        ? '#065f46'
        : id === 'boss_carrier'
          ? '#4c1d95'
          : id === 'boss_thermobaric'
            ? '#9a3412'
            : '#7f1d1d';
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-34, 4, 68, 16, 7);
    ctx.fill();

    ctx.fillStyle = hullColor;
    ctx.strokeStyle = enemy.color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-32, -16, 64, 23, 5);
    ctx.fill();
    ctx.stroke();

    // 보스 포탑 / 코어
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-18, -28, 36, 15, 5);
    ctx.fill();
    ctx.stroke();

    // 핵심 코어 발광 & 대구경 주포/레일건
    ctx.fillStyle = enemy.color;
    ctx.beginPath();
    ctx.arc(0, -20, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(14 - swing * 5, -24, 28, 4.5);
    if (id === 'boss_railmech' || id === 'boss_thermobaric') {
      ctx.fillRect(14 - swing * 5, -17, 28, 4.5);
    }
  }

  renderProjectiles(ctx, projectiles, sx, sy, uScale) {
    for (const p of projectiles) {
      const px = p.x * sx;
      const py = p.y * sy;
      ctx.save();
      if (p.kind === 'heal') {
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(px, py, Math.max(3.5, 5.5 * uScale), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (p.isRocket) {
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(px, py, Math.max(4, 6 * uScale), 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 예광탄 / 레이저 탄두
        ctx.fillStyle = p.color || '#38bdf8';
        ctx.beginPath();
        ctx.arc(px, py, Math.max(2.8, 4.2 * uScale), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  renderEffects(ctx, effects, floatingTexts, sx, sy, uScale) {
    for (const ef of effects) {
      const progress = clamp(ef.elapsed / Math.max(0.01, ef.duration), 0, 1);
      const alpha = (ef.alpha || 0.9) * (1 - progress);
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);

      if (ef.type === 'ring' || ef.type === 'shockwave') {
        const r = (ef.radius + (ef.maxRadius - ef.radius) * progress) * sx;
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = ef.type === 'shockwave' ? Math.max(2, 4 * uScale) : 2 * uScale;
        ctx.beginPath();
        ctx.arc(ef.x * sx, ef.y * sy, Math.max(4, r), 0, Math.PI * 2);
        ctx.stroke();
        if (ef.type === 'shockwave') {
          ctx.fillStyle = ef.color;
          ctx.globalAlpha = Math.max(0, alpha * 0.18);
          ctx.fill();
        }
      } else if (ef.type === 'blast') {
        const r = (8 + (ef.maxRadius || 38) * progress) * uScale;
        ctx.fillStyle = ef.color || '#f97316';
        ctx.beginPath();
        ctx.arc(ef.x * sx, ef.y * sy, r, 0, Math.PI * 2);
        ctx.fill();
      } else if (ef.type === 'beam') {
        ctx.strokeStyle = ef.color || '#4ade80';
        ctx.lineWidth = Math.max(1.5, 2.8 * uScale);
        ctx.beginPath();
        ctx.moveTo(ef.x1 * sx, ef.y1 * sy);
        ctx.lineTo(ef.x2 * sx, ef.y2 * sy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 플로팅 텍스트
    for (const ft of floatingTexts) {
      const progress = clamp(ft.elapsed / ft.duration, 0, 1);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - progress);
      ctx.font = `800 ${Math.max(10, Math.round(13 * uScale))}px "Malgun Gothic", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#050912';
      ctx.fillText(ft.text, ft.x * sx + 1, (ft.y - progress * 26) * sy + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x * sx, (ft.y - progress * 26) * sy);
      ctx.restore();
    }
  }

  renderBossBanner(ctx, game, vw) {
    const boss = game.enemies.find((e) => e.isBoss && e.hp > 0);
    if (!boss) return;
    const barW = Math.min(460, vw * 0.62);
    const barH = 22;
    const bx = (vw - barW) * 0.5;
    const by = 10;
    const ratio = clamp(boss.hp / Math.max(1, boss.maxHp), 0, 1);
    const sideLabel = boss.side === 'west' ? '◀ 서부' : '동부 ▶';

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(bx, by, barW, barH, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.roundRect(bx + 2, by + 2, (barW - 4) * ratio, barH - 4, 4);
    ctx.fill();

    ctx.font = '800 11.5px "Malgun Gothic", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(
      `🚨 [${sideLabel}] ${boss.name}  ${Math.ceil(boss.hp)} / ${boss.maxHp}`,
      vw * 0.5,
      by + barH * 0.5 + 0.5
    );
    ctx.restore();
  }

  renderHeroPortrait(canvas, heroType, overrideCfg = null, customizer = null) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const cfg = overrideCfg || CONFIG.HEROES[heroType] || {};
    const accessory = cfg.accessory || 'none';
    const customImg = cfg.useNoCustomImage
      ? null
      : cfg.overrideImageEl || (customizer ? customizer.getCustomImage('hero', heroType) : null);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    const s = canvas.width / 78;
    ctx.translate(canvas.width * 0.5, canvas.height * 0.56);
    ctx.scale(s, s);

    this.drawCharacterAccessory(ctx, accessory, 24, 0, 'back');
    if (customImg) {
      const sz = 62;
      ctx.drawImage(customImg, -sz * 0.5, -sz * 0.52, sz, sz);
    } else {
      ctx.save();
      ctx.scale(1.4, 1.4);
      this.drawModernHeroBody(ctx, cfg.visualType || heroType, 2, 0, 0, cfg.color);
      ctx.restore();
    }
    this.drawCharacterAccessory(ctx, accessory, 24, 0, 'front');
    ctx.restore();
  }

  renderEnemyPortrait(canvas, enemyCfg, customizer = null) {
    if (!canvas || !enemyCfg) return;
    const ctx = canvas.getContext('2d');
    const id = enemyCfg.id;
    const accessory = enemyCfg.accessory || 'none';
    const customImg = enemyCfg.useNoCustomImage
      ? null
      : enemyCfg.overrideImageEl || (customizer ? customizer.getCustomImage('enemy', id) : null);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    const s = canvas.width / 78;
    ctx.translate(canvas.width * 0.5, canvas.height * 0.56);
    ctx.scale(s, s);

    const previewRadius = enemyCfg.isBoss ? 28 : 22;
    this.drawCharacterAccessory(ctx, accessory, previewRadius, 0, 'back');
    if (customImg) {
      const sz = 64;
      ctx.drawImage(customImg, -sz * 0.5, -sz * 0.52, sz, sz);
    } else {
      const bodyScale = enemyCfg.isBoss ? 0.85 : 1.18;
      ctx.save();
      ctx.scale(bodyScale, bodyScale);
      this.drawModernEnemyBody(
        ctx,
        {
          type: enemyCfg.visualType || id,
          color: enemyCfg.color,
          radius: enemyCfg.radius || 20,
          uid: 1
        },
        0,
        0
      );
      ctx.restore();
    }
    this.drawCharacterAccessory(ctx, accessory, previewRadius, 0, 'front');
    ctx.restore();
  }
}
