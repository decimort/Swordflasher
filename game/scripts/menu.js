const screens = {
  STARTING_MENU: [["PlayButton", "Gameplay"], ["CreditsButton", "Credits"], ["ControlsButton", "Controls"]],
  Controls: [["BackButton", "STARTING_MENU"]],
  Credits: [["BackButton", "STARTING_MENU"]]
};

export function installMenu(runtime) {
  let endingTime = 0;
  let page = 0;
  function advanceEnding() {
    if (runtime.layout.name !== "Ending" || endingTime < 0.45 || leaving) return;
    if (page === 2) {
      leaving = true;
      runtime.goToLayout("STARTING_MENU");
      return;
    }
    page++;
    endingTime = 0;
    runtime.objects.EndPanel.getFirstInstance().setAnimation("Scene"+page,"beginning");
  }
  let selected = 0;
  let leaving = false;
  let lastX, lastY;
  const buttons = () => screens[runtime.layout?.name];
  function draw() {
    buttons()?.forEach(([type], i) => {
      const button = runtime.objects[type].getFirstInstance();
      if (button) button.colorRgb = i === selected ? [1, 1, 1] : [0.63, 0.63, 0.72];
    });
  }
  function hit() {
    const x = runtime.mouse.getMouseX("Menu");
    const y = runtime.mouse.getMouseY("Menu");
    lastX = x;
    lastY = y;
    return buttons().findIndex(([type]) => {
      const b = runtime.objects[type].getFirstInstance();
      return b && Math.abs(x-b.x) <= b.width/2 && Math.abs(y-b.y) <= b.height/2;
    });
  }
  function activate(i) {
    if (leaving || !buttons()?.[i]) return;
    leaving = true;
    runtime.goToLayout(buttons()[i][1]);
  }
  runtime.addEventListener("afteranylayoutstart", () => {
    page = endingTime = 0;
    selected = 0;
    leaving = false;
    lastX = lastY = undefined;
    draw();
  });
  runtime.addEventListener("tick", () => {
    if (runtime.layout.name === "Ending") {
      endingTime += runtime.dt;
      const panel = runtime.objects.EndPanel.getFirstInstance();
      panel.opacity = Math.min(1, endingTime * 2.5);
      runtime.objects.Princess.getFirstInstance().opacity = panel.opacity;
      if (endingTime > 6 && page < 2) advanceEnding();
      return;
    }
    if (!buttons()) return;
    if (lastX === runtime.mouse.getMouseX("Menu") && lastY === runtime.mouse.getMouseY("Menu")) return;
    const i = hit();
    if (i >= 0) { selected = i; draw(); }
  });
  runtime.addEventListener("mousedown", event => {
    if (event.button === 0) advanceEnding();
    if (buttons() && event.button === 0) activate(hit());
  });
  runtime.addEventListener("keydown", event => {
    if (!event.repeat && ["Enter","Space","Escape"].includes(event.code)) advanceEnding();
    const list = buttons();
    if (!list || event.repeat) return;
    if (event.code === "Escape" && list.length === 1) activate(0);
    if (event.code === "Enter" || event.code === "Space") activate(selected);
    if (["ArrowUp","ArrowDown","KeyW","KeyS"].includes(event.code)) {
      const step = ["ArrowUp", "KeyW"].includes(event.code) ? -1 : 1;
      selected = (selected + step + list.length) % list.length;
      draw();
    }
  });
}
