"use client";

import { useEffect, useRef } from "react";

export function TinCanTelephone() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvasElement = canvasRef.current;

    if (!canvasElement) {
      return;
    }

    const canvas = canvasElement;
    const contextValue = canvas.getContext("2d");

    if (!contextValue) {
      return;
    }

    const context = contextValue;

    function resizeCanvas() {
      const ratio = window.devicePixelRatio || 1;
      const width = canvas.offsetWidth;
      const height = canvas.offsetHeight;

      canvas.width = Math.floor(width * ratio);
      canvas.height = Math.floor(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    }

    resizeCanvas();

    const resizeObserver = new ResizeObserver(resizeCanvas);
    resizeObserver.observe(canvas);

    const leftFigure = () => ({
      x: canvas.offsetWidth * 0.11,
      groundY: canvas.offsetHeight * 0.82,
    });

    const rightFigure = () => ({
      x: canvas.offsetWidth * 0.89,
      groundY: canvas.offsetHeight * 0.43,
    });

    function drawFigure(x: number, groundY: number, facingRight: boolean) {
      const direction = facingRight ? 1 : -1;
      const scale = Math.max(0.74, Math.min(canvas.offsetWidth, canvas.offsetHeight) / 790);
      const headRadius = 21 * scale;
      const headCenterY = groundY - 122 * scale;
      const bodyTopY = headCenterY + headRadius + 6 * scale;
      const bodyBottomY = groundY - 34 * scale;
      const shoulderY = bodyTopY + 8 * scale;
      const armJointX = x + direction * 2 * scale;
      const elbowX = x + direction * 28 * scale;
      const elbowY = shoulderY + 18 * scale;
      const handX = x + direction * 44 * scale;
      const handY = shoulderY - 2 * scale;
      const idleElbowX = x - direction * 18 * scale;
      const idleElbowY = shoulderY + 30 * scale;
      const idleHandX = x - direction * 34 * scale;
      const idleHandY = shoulderY + 56 * scale;
      const legTopY = bodyBottomY;
      const cupLength = 28 * scale;
      const cupOpenWidth = 16 * scale;
      const cupClosedWidth = 8 * scale;
      const cupCenterX = handX + direction * 17 * scale;
      const cupCenterY = handY - 1 * scale;
      const cupAngle = (direction * 18 * Math.PI) / 180;

      context.save();
      context.strokeStyle = "#ffffff";
      context.lineWidth = 2.7 * scale;
      context.lineCap = "round";
      context.lineJoin = "round";

      context.beginPath();
      context.arc(x, headCenterY, headRadius, 0, Math.PI * 2);
      context.stroke();

      context.beginPath();
      context.moveTo(x, bodyTopY);
      context.lineTo(x, bodyBottomY);
      context.stroke();

      context.beginPath();
      context.moveTo(armJointX, shoulderY);
      context.lineTo(elbowX, elbowY);
      context.lineTo(handX, handY);
      context.stroke();

      context.beginPath();
      context.moveTo(x - direction * 2 * scale, shoulderY + 8 * scale);
      context.lineTo(idleElbowX, idleElbowY);
      context.lineTo(idleHandX, idleHandY);
      context.stroke();

      context.beginPath();
      context.moveTo(x, legTopY);
      context.lineTo(x - 11 * scale, groundY);
      context.moveTo(x, legTopY);
      context.lineTo(x + 11 * scale, groundY);
      context.stroke();

      context.beginPath();
      context.moveTo(x - 48 * scale, groundY);
      context.lineTo(x + 54 * scale, groundY);
      context.stroke();

      context.beginPath();
      context.arc(x - 13 * scale, headCenterY - 6 * scale, 3.2 * scale, 0, Math.PI * 2);
      context.stroke();

      context.beginPath();
      context.arc(x + 4 * scale, headCenterY - 10 * scale, 3.2 * scale, 0, Math.PI * 2);
      context.stroke();

      context.beginPath();
      context.arc(x + 1 * scale, headCenterY + 10 * scale, 4.1 * scale, 0, Math.PI * 2);
      context.stroke();

      context.translate(cupCenterX, cupCenterY);
      context.rotate(cupAngle);
      context.beginPath();
      context.moveTo(-cupLength * 0.44, -cupClosedWidth * 0.5);
      context.lineTo(cupLength * 0.18, -cupOpenWidth * 0.52);
      context.lineTo(cupLength * 0.38, 0);
      context.lineTo(cupLength * 0.18, cupOpenWidth * 0.52);
      context.lineTo(-cupLength * 0.44, cupClosedWidth * 0.5);
      context.closePath();
      context.stroke();

      context.beginPath();
      context.ellipse(cupLength * 0.18, 0, cupOpenWidth * 0.18, cupOpenWidth * 0.5, 0, -Math.PI / 2, Math.PI / 2);
      context.stroke();

      context.restore();

      const cupTipX = cupCenterX + Math.cos(cupAngle) * cupLength * 0.34;
      const cupTipY = cupCenterY + Math.sin(cupAngle) * cupLength * 0.34;

      return { cupTipX, cupTipY, scale };
    }

    function drawWaves(originX: number, originY: number, facingRight: boolean, alpha: number) {
      if (alpha <= 0.01) {
        return;
      }

      const centerAngle = facingRight ? 0 : Math.PI;
      const spread = 0.9;

      context.save();
      context.strokeStyle = "#ffffff";
      context.lineWidth = 2;
      context.lineCap = "round";

      for (let index = 1; index <= 3; index += 1) {
        context.globalAlpha = alpha * (1 - (index - 1) * 0.18);
        context.beginPath();
        context.arc(originX, originY, index * 28, centerAngle - spread, centerAngle + spread);
        context.stroke();
      }

      context.restore();
    }

    function drawThread(
      leftCup: { cupTipX: number; cupTipY: number },
      rightCup: { cupTipX: number; cupTipY: number },
      speaker: number,
      progress: number,
    ) {
      const x1 = leftCup.cupTipX;
      const y1 = leftCup.cupTipY;
      const x2 = rightCup.cupTipX;
      const y2 = rightCup.cupTipY;
      const midX = (x1 + x2) / 2;
      const midY = Math.max(y1, y2) + canvas.offsetHeight * 0.18;
      const dash = 10;
      const gap = 9;
      const total = dash + gap;

      context.save();
      context.strokeStyle = "#ffffff";
      context.lineWidth = 2.2;
      context.globalAlpha = 0.92;
      context.lineCap = "round";
      context.setLineDash([dash, gap]);

      if (speaker === 0) {
        context.lineDashOffset = -(progress * total * 2.4);
      } else if (speaker === 1) {
        context.lineDashOffset = progress * total * 2.4;
      } else {
        context.lineDashOffset = 0;
      }

      context.beginPath();
      context.moveTo(x1, y1);
      context.quadraticCurveTo(midX, midY, x2, y2);
      context.stroke();
      context.restore();
    }

    const speakFrames = 145;
    const pauseFrames = 38;
    const cycleFrames = (speakFrames + pauseFrames) * 2;

    function getState(frame: number) {
      const phase = frame % cycleFrames;

      if (phase < speakFrames) {
        return { speaker: 0, progress: phase / speakFrames };
      }

      if (phase < speakFrames + pauseFrames) {
        return { speaker: -1, progress: 0 };
      }

      if (phase < speakFrames * 2 + pauseFrames) {
        return {
          speaker: 1,
          progress: (phase - speakFrames - pauseFrames) / speakFrames,
        };
      }

      return { speaker: -1, progress: 0 };
    }

    function waveAlpha(progress: number) {
      const envelope = progress < 0.08 ? progress / 0.08 : progress > 0.88 ? (1 - progress) / 0.12 : 1;
      const pulse = 0.76 + 0.24 * Math.sin(progress * Math.PI * 7);
      return envelope * pulse;
    }

    let frame = 0;
    let animationFrameId = 0;

    function loop() {
      context.clearRect(0, 0, canvas.offsetWidth, canvas.offsetHeight);

      const left = leftFigure();
      const right = rightFigure();
      const leftCup = drawFigure(left.x, left.groundY, true);
      const rightCup = drawFigure(right.x, right.groundY, false);
      const { speaker, progress } = getState(frame);
      const alpha = waveAlpha(progress);

      if (speaker === 0) {
        drawWaves(leftCup.cupTipX, leftCup.cupTipY, true, alpha);
      }

      if (speaker === 1) {
        drawWaves(rightCup.cupTipX, rightCup.cupTipY, false, alpha);
      }

      drawThread(leftCup, rightCup, speaker, progress);

      frame += 1;
      animationFrameId = window.requestAnimationFrame(loop);
    }

    animationFrameId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />;
}
