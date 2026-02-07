export class RenderUtils {
  static withCamera(ctx, camera, drawFn) {
    ctx.save();
    if (camera) {
      // Math.floor prevents sub-pixel blurring which can occur with smooth camera movement
      ctx.translate(-Math.floor(camera.position.x), -Math.floor(camera.position.y));
    }
    drawFn();
    ctx.restore();
  }
}