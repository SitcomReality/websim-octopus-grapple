export class MainMenu {
  constructor(onPlay, onEditor, onLoadLevel) {
    this.onPlay = onPlay;
    this.onEditor = onEditor;
    this.onLoadLevel = onLoadLevel;
    this.visible = true;
    this.selectedLevel = 0;
    this.levels = ['Test Level 01'];
    
    this.setupUI();
  }

  setupUI() {
    const container = document.createElement('div');
    container.id = 'main-menu';
    container.innerHTML = `
      <div class="menu-content">
        <h1>Grapple Game</h1>
        <div class="menu-section">
          <h2>Select Level</h2>
          <select id="level-select">
            ${this.levels.map((name, i) => `<option value="${i}">${name}</option>`).join('')}
          </select>
        </div>
        <div class="menu-buttons">
          <button id="play-btn">Play</button>
          <button id="editor-btn">Level Editor</button>
          <button id="load-btn">Load Custom Level</button>
        </div>
        <input type="file" id="file-input" accept=".json" style="display:none">
      </div>
    `;
    
    document.body.appendChild(container);
    
    document.getElementById('play-btn').addEventListener('click', () => {
      this.selectedLevel = parseInt(document.getElementById('level-select').value);
      this.hide();
      this.onPlay(this.selectedLevel);
    });
    
    document.getElementById('editor-btn').addEventListener('click', () => {
      this.hide();
      this.onEditor();
    });
    
    document.getElementById('load-btn').addEventListener('click', () => {
      document.getElementById('file-input').click();
    });
    
    document.getElementById('file-input').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (event) => {
          try {
            const data = JSON.parse(event.target.result);
            this.hide();
            this.onLoadLevel(data);
          } catch (err) {
            alert('Error loading level file');
          }
        };
        reader.readAsText(file);
      }
    });
  }

  show() {
    this.visible = true;
    document.getElementById('main-menu').style.display = 'flex';
  }

  hide() {
    this.visible = false;
    document.getElementById('main-menu').style.display = 'none';
  }
}