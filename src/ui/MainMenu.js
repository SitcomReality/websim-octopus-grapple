export class MainMenu {
  constructor(onPlay, onEditor, onLoadLevel) {
    this.handlers = { onPlay, onEditor, onLoadLevel };
    this.levels = ['Test Level 01', 'The Cavern', 'The Gauntlet'];
    this.setupUI();
  }

  setupUI() {
    const container = document.createElement('div');
    container.id = 'main-menu';
    container.innerHTML = `
      <div class="menu-content">
        <h1>Octo-Grip</h1>
        <div class="menu-section">
          <h2>Select Level</h2>
          <select id="level-select">
            ${this.levels.map((name, i) => `<option value="${i}">${name}</option>`).join('')}
          </select>
        </div>
        <div class="menu-buttons">
          <button data-action="play">Play</button>
          <button data-action="editor">Level Editor</button>
          <button data-action="load">Load Custom Level</button>
        </div>
        <input type="file" id="file-input" accept=".json" style="display:none">
      </div>
    `;
    
    document.body.appendChild(container);

    container.addEventListener('click', (e) => {
      const action = e.target.dataset.action;
      if (!action) return;

      if (action === 'play') {
        const levelIndex = parseInt(document.getElementById('level-select').value);
        this.hide();
        this.handlers.onPlay(levelIndex);
      } else if (action === 'editor') {
        this.hide();
        this.handlers.onEditor();
      } else if (action === 'load') {
        document.getElementById('file-input').click();
      }
    });
    
    document.getElementById('file-input').onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const data = JSON.parse(event.target.result);
          this.hide();
          this.handlers.onLoadLevel(data);
        } catch (err) {
          alert('Error loading level file');
        }
      };
      reader.readAsText(file);
    };
  }

  show() { document.getElementById('main-menu').style.display = 'flex'; }
  hide() { document.getElementById('main-menu').style.display = 'none'; }
}