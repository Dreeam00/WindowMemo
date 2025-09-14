document.addEventListener('DOMContentLoaded', () => {
    const buttonAudio = new Audio('button.mp3');
    const clickAudio = new Audio('click.mp3');
    const inputAudio = new Audio('input.mp3');

    const playSound = (audio) => {
        audio.currentTime = 0;
        audio.play().catch(e => {}); // Ignore errors if audio can't play
    };

    document.addEventListener('click', (e) => {
        const target = e.target;
        // Buttons, icons, and close boxes get the 'button' sound
        if (target.closest('button, .note-close-box, .desktop-icon')) {
            playSound(buttonAudio);
        } 
        // Clicks NOT on interactive elements get the 'click' sound
        else if (!target.closest('input, [contenteditable], textarea, .note-resize-handle, .note-header')) {
            playSound(clickAudio);
        }
    }, true);

    window.addEventListener('keydown', (e) => {
        const target = e.target;
        if (target.isContentEditable || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
            // Play sound for typing, but not for modifier keys etc.
            if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter') {
                playSound(inputAudio);
            }
        }
    }, true);
    
    const pinboard = document.getElementById('pinboard-container');
    const selectionRect = document.getElementById('selection-rectangle');
    const resetIcon = document.getElementById('icon-reset');
    const settingsIcon = document.getElementById('icon-settings');

    // Dialogs
    const confirmOverlay = document.getElementById('confirm-dialog-overlay');
    const confirmOkBtn = document.getElementById('confirm-ok-btn');
    const confirmCancelBtn = document.getElementById('confirm-cancel-btn');
    const settingsOverlay = document.getElementById('settings-dialog-overlay');
    const settingsCloseBtn = document.getElementById('settings-close-btn');
    const contextMenu = document.getElementById('context-menu');
    const newNoteBtn = document.getElementById('context-menu-new-note');
    

    // Menu Bar Items
    const menuItems = document.querySelectorAll('.menu-item');
    const menuNewNote = document.getElementById('menu-new-note');
    const menuClearAll = document.getElementById('menu-clear-all');
    const menuCut = document.getElementById('menu-cut');
    const menuCopy = document.getElementById('menu-copy');
    const menuPaste = document.getElementById('menu-paste');
    const menuZoomIn = document.getElementById('menu-zoom-in');
    const menuZoomOut = document.getElementById('menu-zoom-out');
    const menuSettings = document.getElementById('menu-settings');
    const menuExit = document.getElementById('menu-exit');

    const menuExportTxt = document.getElementById('menu-export-txt');
    const menuExportJson = document.getElementById('menu-export-json');
    const menuImportJson = document.getElementById('menu-import-json');
    const menuToggleGrid = document.getElementById('menu-toggle-grid');
    const themeDefault = document.getElementById('theme-default');
    const themeLight = document.getElementById('theme-light'); // New
    const themeDark = document.getElementById('theme-dark');
    const themeHighContrast = document.getElementById('theme-high-contrast'); // New
    const themeTerminal = document.getElementById('theme-terminal');
    const themeWindows = document.getElementById('theme-windows');
    const themeSepia = document.getElementById('theme-sepia');
    const themeMonokai = document.getElementById('theme-monokai');
    const themeAero = document.getElementById('theme-aero');
    
    const menuAbout = document.getElementById('menu-about');

    // Dialogs
    const aboutOverlay = document.getElementById('about-dialog-overlay');
    const aboutCloseBtn = document.getElementById('about-close-btn');
    const shutdownOverlay = document.getElementById('shutdown-overlay');

    // Settings Inputs
    const gridSizeInput = document.getElementById('grid-size-input');
    const checkerSizeInput = document.getElementById('checker-size-input');
    const fontSizeInput = document.getElementById('font-size-input');
    const gridSizeValue = document.getElementById('grid-size-value');
    const checkerSizeValue = document.getElementById('checker-size-value');
    const fontSizeValue = document.getElementById('font-size-value');

    let GRID_CELL_SIZE = 20;
    let notes = [];
    let noteCounter = 0;
    let activeNote = null;
    let isDragging = false, isResizing = false, isSelecting = false;
    let startX, startY, offsetX, offsetY;
    let contextMenuX, contextMenuY;

    let settings = {
        gridSize: 20,
        checkerSize: 4,
        fontSize: 18
    };

    const darkModeToggle = document.getElementById('darkMode');

    // --- Settings Functions ---
    const applySettings = () => {
        GRID_CELL_SIZE = settings.gridSize;
        document.documentElement.style.setProperty('--grid-cell-size', `${settings.gridSize}px`);
        document.documentElement.style.setProperty('--checkerboard-size', `${settings.checkerSize}px`);
        document.documentElement.style.setProperty('--font-size', `${settings.fontSize}px`);
        
        // Update display values
        gridSizeValue.textContent = settings.gridSize;
        checkerSizeValue.textContent = settings.checkerSize;
        fontSizeValue.textContent = settings.fontSize;

        // Update input ranges to reflect current settings
        gridSizeInput.value = settings.gridSize;
        checkerSizeInput.value = settings.checkerSize;
        fontSizeInput.value = settings.fontSize;

        document.getElementById('darkMode').checked = settings.darkMode; // Apply dark mode setting
        
        // Re-render all notes to apply Markdown setting
        notes.forEach(noteData => {
            const noteElement = document.querySelector(`.note[data-id="${noteData.id}"]`);
            if (noteElement) {
                updateNoteContentDisplay(noteElement, noteData.content);
            }
        });
    };

    const saveSettings = () => {
        localStorage.setItem('grid-pinboard-settings', JSON.stringify(settings));
    };

    const loadSettings = () => {
        const savedSettings = JSON.parse(localStorage.getItem('grid-pinboard-settings'));
        if (savedSettings) {
            settings = Object.assign(settings, savedSettings);
        }
        // Load individual settings from localStorage if they exist, otherwise use default
        settings.darkMode = localStorage.getItem('darkMode') === 'true'; // Ensure darkMode is loaded

        applySettings();
    };

    // --- Core Functions ---
    const snapToGrid = (value) => Math.round(value / GRID_CELL_SIZE) * GRID_CELL_SIZE;

    const saveNotes = () => {
        localStorage.setItem('grid-pinboard-notes-desktop', JSON.stringify({ notes, noteCounter }));
    };

    const loadNotes = () => {
        const savedData = JSON.parse(localStorage.getItem('grid-pinboard-notes-desktop') || 'null');
        if (savedData) {
            noteCounter = savedData.noteCounter || 0;
            savedData.notes.forEach(noteData => createNote(noteData));
        }
        // After notes are loaded, apply settings which will re-render them with markdown if enabled
        applySettings(); 
    };

    const resetApp = () => {
        confirmOverlay.classList.remove('hidden');
    };

    const performReset = () => {
        notes = [];
        noteCounter = 0;
        saveNotes();
        Array.from(pinboard.querySelectorAll('.note')).forEach(noteEl => pinboard.removeChild(noteEl));
        confirmOverlay.classList.add('hidden');
    };

    // --- Edit Functions ---
    const executeEditCommand = (command) => {
        // Check if the focus is inside a note's content area
        if (document.activeElement && document.activeElement.classList.contains('note-content')) {
            document.execCommand(command);
        } else {
            alert(`Please select text within a note to ${command}.`);
        }
    };

    // --- Context Menu Functions ---
    const showContextMenu = (e) => {
        e.preventDefault();
        contextMenuX = e.clientX;
        contextMenuY = e.clientY;
        contextMenu.style.left = `${contextMenuX}px`;
        contextMenu.style.top = `${contextMenuY}px`;
        contextMenu.classList.remove('hidden');
    };

    const hideContextMenu = () => {
        contextMenu.classList.add('hidden');
    };

    // --- Menu Bar Functions ---
    let isMenuOpen = false;

    const closeAllMenus = () => {
        menuItems.forEach(item => {
            item.classList.remove('active');
            item.querySelector('.dropdown-menu').classList.add('hidden');
        });
        isMenuOpen = false;
    };

    const createNewNoteInCenter = () => {
        const containerRect = pinboard.getBoundingClientRect();
        const x = containerRect.width / 2 - (GRID_CELL_SIZE * 10) / 2;
        const y = containerRect.height / 2 - (GRID_CELL_SIZE * 8) / 2;
        createNote({
            x: snapToGrid(x),
            y: snapToGrid(y),
            width: snapToGrid(GRID_CELL_SIZE * 10),
            height: snapToGrid(GRID_CELL_SIZE * 8),
            content: ''
        });
    };

    const zoom = (direction) => {
        const step = 2;
        const min = 10;
        const max = 40;
        let newSize = settings.gridSize + (direction * step);
        if (newSize < min) newSize = min;
        if (newSize > max) newSize = max;
        settings.gridSize = newSize;
        applySettings();
        saveSettings();
    };

    const exportToTxt = () => {
        let content = `Grid Pinboard Notes - Exported on ${new Date().toLocaleString()}\r\n`;
        content += '==================================================\r\n\r\n';
        notes.forEach(note => {
            content += `--- ${note.title} ---\r\n`;
            const tempDiv = document.createElement('div');
            tempDiv.innerHTML = note.content;
            const plainText = tempDiv.textContent || tempDiv.innerText || '';
            content += `${plainText}\r\n\r\n`;
        });

        const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'grid-pinboard-notes.txt';
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(a.href);
    };

    const exportToJson = () => {
        const data = { notes: notes, noteCounter: noteCounter, settings: settings };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'grid-pinboard-notes.json';
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(a.href);
    };

    

    const setTheme = (themeName) => {
        document.body.classList.remove('dark-theme', 'terminal-theme', 'windows-theme', 'sepia-theme', 'monokai-theme', 'light-theme', 'high-contrast-theme', 'aero-theme'); // Remove all theme classes
        if (themeName !== 'default') {
            document.body.classList.add(themeName);
        }
        localStorage.setItem('grid-pinboard-theme', themeName);
    };

    const toggleGrid = () => {
        document.body.classList.toggle('grid-hidden');
        localStorage.setItem('grid-pinboard-grid-hidden', document.body.classList.contains('grid-hidden'));
    };

    // Helper to update note content display based on Markdown setting
    const updateNoteContentDisplay = (noteElement, content) => {
        const contentElement = noteElement.querySelector('.note-content');
        contentElement.innerHTML = content;
        contentElement.contentEditable = 'true';
    };

    // --- Note Creation ---
    const createNote = (noteData) => {
        if (!noteData.id) {
            noteCounter++;
            noteData = { 
                id: Date.now(), 
                x: noteData.x, 
                y: noteData.y, 
                width: noteData.width, 
                height: noteData.height, 
                title: `Note-${noteCounter}`,
                content: noteData.content || '',
                backgroundColor: noteData.backgroundColor || 'var(--note-background)' // Default background color
            };
            notes.push(noteData);
        }
        const noteElement = document.createElement('div');
        noteElement.className = 'note';
        noteElement.dataset.id = noteData.id;
        noteElement.style.left = `${noteData.x}px`;
        noteElement.style.top = `${noteData.y}px`;
        noteElement.style.width = `${noteData.width}px`;
        noteElement.style.height = `${noteData.height}px`;
        noteElement.style.backgroundColor = noteData.backgroundColor; // Apply background color
        noteElement.innerHTML = `<div class="note-header"><div class="note-close-box"></div><div class="note-title"><span></span></div></div><div class="note-content"></div><div class="note-resize-handle"></div>`;
        noteElement.querySelector('.note-title span').textContent = noteData.title;
        const titleElement = noteElement.querySelector('.note-title span');

        // Event listeners for title editing
        titleElement.addEventListener('dblclick', () => {
            titleElement.contentEditable = 'true';
            titleElement.focus();
        });

        titleElement.addEventListener('blur', () => {
            titleElement.contentEditable = 'false';
            noteData.title = titleElement.textContent;
            saveNotes();
        });

        titleElement.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                titleElement.blur();
            }
        });
        
        updateNoteContentDisplay(noteElement, noteData.content); // Use rawContent if available

        const contentElement = noteElement.querySelector('.note-content');
        
        // Event listener for editing raw Markdown
        contentElement.addEventListener('dblclick', () => {
            contentElement.contentEditable = 'true';
            contentElement.focus();
        });

        contentElement.addEventListener('blur', () => {
            noteData.content = contentElement.innerHTML;
            saveNotes();
        });

        contentElement.addEventListener('input', () => {
            noteData.content = contentElement.innerHTML;
            saveNotes();
        });

        noteElement.querySelector('.note-close-box').addEventListener('click', () => { notes = notes.filter(n => n.id !== noteData.id); saveNotes(); pinboard.removeChild(noteElement); });
        noteElement.querySelector('.note-header').addEventListener('mousedown', (e) => onDragStart(e, noteElement));
        noteElement.querySelector('.note-resize-handle').addEventListener('mousedown', (e) => onResizeStart(e, noteElement));
        pinboard.appendChild(noteElement);
        if(notes.findIndex(n => n.id === noteData.id) === -1) notes.push(noteData);
        saveNotes();
    };

    // --- Event Handlers ---
    function onDragStart(e, note) { if(e.target.closest('.note-close-box')) return; e.preventDefault(); e.stopPropagation(); isDragging = true; activeNote = note; activeNote.classList.add('is-dragging'); offsetX = e.clientX - activeNote.offsetLeft; offsetY = e.clientY - activeNote.offsetTop; }
    function onResizeStart(e, note) { e.preventDefault(); e.stopPropagation(); isResizing = true; activeNote = note; activeNote.classList.add('is-resizing'); startX = e.clientX; startY = e.clientY; }
    function onSelectionStart(e) { if (e.target.closest('.desktop-icon') || e.target.closest('.note') || e.target.closest('#context-menu')) return; hideContextMenu(); isSelecting = true; startX = e.clientX; startY = e.clientY; selectionRect.style.left = `${startX}px`; selectionRect.style.top = `${startY}px`; selectionRect.style.width = '0px'; selectionRect.style.height = '0px'; selectionRect.style.display = 'block'; }
    function onMouseMove(e) { if (isDragging && activeNote) { let newX = e.clientX - offsetX; let newY = e.clientY - offsetY; activeNote.style.left = `${newX}px`; activeNote.style.top = `${newY}px`; } else if (isResizing && activeNote) { let newWidth = e.clientX - parseFloat(activeNote.style.left); let newHeight = e.clientY - parseFloat(activeNote.style.top); activeNote.style.width = `${newWidth > GRID_CELL_SIZE * 4 ? newWidth : GRID_CELL_SIZE * 4}px`; activeNote.style.height = `${newHeight > GRID_CELL_SIZE * 4 ? newHeight : GRID_CELL_SIZE * 4}px`; } else if (isSelecting) { let width = e.clientX - startX; let height = e.clientY - startY; selectionRect.style.width = `${Math.abs(width)}px`; selectionRect.style.height = `${Math.abs(height)}px`; selectionRect.style.left = `${width > 0 ? startX : e.clientX}px`; selectionRect.style.top = `${height > 0 ? startY : e.clientY}px`; } } 
    function onMouseUp(e) { if (isDragging && activeNote) { const noteData = notes.find(n => n.id == activeNote.dataset.id); noteData.x = snapToGrid(activeNote.offsetLeft); noteData.y = snapToGrid(activeNote.offsetTop); activeNote.style.left = `${noteData.x}px`; activeNote.style.top = `${noteData.y}px`; saveNotes(); activeNote.classList.remove('is-dragging'); } else if (isResizing && activeNote) { const noteData = notes.find(n => n.id == activeNote.dataset.id); noteData.width = snapToGrid(activeNote.offsetWidth); noteData.height = snapToGrid(activeNote.offsetHeight); activeNote.style.width = `${noteData.width}px`; activeNote.style.height = `${noteData.height}px`; saveNotes(); activeNote.classList.remove('is-resizing'); } else if (isSelecting) { const rect = selectionRect.getBoundingClientRect(); const containerRect = pinboard.getBoundingClientRect(); if (rect.width > GRID_CELL_SIZE * 2 && rect.height > GRID_CELL_SIZE * 2) { createNote({ x: snapToGrid(rect.left - containerRect.left), y: snapToGrid(rect.top - containerRect.top), width: snapToGrid(rect.width), height: snapToGrid(rect.height), content: '' }); } selectionRect.style.display = 'none'; } isDragging = false; isResizing = false; isSelecting = false; activeNote = null; }

    // --- Initial Setup ---

    // --- Global Click/Mouse Handlers ---
    window.addEventListener('click', (e) => {
        // Hide context menu if click is not on it
        if (!e.target.closest('#context-menu')) {
            hideContextMenu();
        }
        // Hide menu bar dropdowns if click is not on a menu item
        // The mousedown event on menu items will handle opening
        if (!e.target.closest('.menu-item')) {
            closeAllMenus();
        }
    });
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    // --- Pinboard Handlers ---
    pinboard.addEventListener('mousedown', onSelectionStart);
    pinboard.addEventListener('dblclick', showContextMenu);
    pinboard.addEventListener('contextmenu', showContextMenu); // Also open on right-click

    // --- Menu Bar Logic ---
    menuItems.forEach(item => {
        const span = item.querySelector('span');
        const dropdown = item.querySelector('.dropdown-menu');

        span.addEventListener('mousedown', (e) => {
            e.preventDefault();
            if (item.classList.contains('active')) {
                closeAllMenus();
            } else {
                closeAllMenus();
                item.classList.add('active');
                dropdown.classList.remove('hidden');
                isMenuOpen = true;
            }
        });

        item.addEventListener('mouseover', () => {
            if (isMenuOpen && !item.classList.contains('active')) {
                closeAllMenus();
                item.classList.add('active');
                dropdown.classList.remove('hidden');
                isMenuOpen = true;
            }
        });
    });

    // --- Menu Item Actions ---
    menuNewNote.addEventListener('click', () => {
        closeAllMenus();
        createNewNoteInCenter();
    });
    menuClearAll.addEventListener('click', () => {
        closeAllMenus();
        resetApp();
    });

    menuCut.addEventListener('click', () => {
        closeAllMenus();
        executeEditCommand('cut');
    });

    menuCopy.addEventListener('click', () => {
        closeAllMenus();
        executeEditCommand('copy');
    });

    menuPaste.addEventListener('click', () => {
        closeAllMenus();
        executeEditCommand('paste');
    });
    menuSettings.addEventListener('click', () => {
        closeAllMenus();
        settingsOverlay.classList.remove('hidden');
    });
    menuZoomIn.addEventListener('click', () => {
        closeAllMenus();
        zoom(1);
    });
    menuZoomOut.addEventListener('click', () => {
        closeAllMenus();
        zoom(-1);
    });
    menuExit.addEventListener('click', () => {
        closeAllMenus();
        shutdownOverlay.classList.add('visible');
    });

    menuExportTxt.addEventListener('click', () => {
        closeAllMenus();
        exportToTxt();
    });

    menuExportJson.addEventListener('click', () => {
        closeAllMenus();
        exportToJson();
    });

    menuImportJson.addEventListener('click', () => {
        closeAllMenus();
        importJson();
    });

    

    menuToggleGrid.addEventListener('click', () => {
        closeAllMenus();
        toggleGrid();
    });

    themeDefault.addEventListener('click', () => {
        closeAllMenus();
        setTheme('default');
    });

    themeDark.addEventListener('click', () => {
        closeAllMenus();
        setTheme('dark-theme');
    });

    themeTerminal.addEventListener('click', () => {
        closeAllMenus();
        setTheme('terminal-theme');
    });

    themeWindows.addEventListener('click', () => {
        closeAllMenus();
        setTheme('windows-theme');
    });

    themeSepia.addEventListener('click', () => {
        closeAllMenus();
        setTheme('sepia-theme');
    });

    themeMonokai.addEventListener('click', () => {
        closeAllMenus();
        setTheme('monokai-theme');
    });

    // New theme event listeners
    themeLight.addEventListener('click', () => {
        closeAllMenus();
        setTheme('light-theme');
    });

    themeHighContrast.addEventListener('click', () => {
        closeAllMenus();
        setTheme('high-contrast-theme');
    });

    themeAero.addEventListener('click', () => {
        closeAllMenus();
        setTheme('aero-theme');
    });

    

    menuAbout.addEventListener('click', () => {
        closeAllMenus();
        aboutOverlay.classList.remove('hidden');
    });

    // --- Context Menu Actions ---
    newNoteBtn.addEventListener('click', () => {
        hideContextMenu();
        const containerRect = pinboard.getBoundingClientRect();
        createNote({
            x: snapToGrid(contextMenuX - containerRect.left),
            y: snapToGrid(contextMenuY - containerRect.top),
            width: snapToGrid(GRID_CELL_SIZE * 10),
            height: snapToGrid(GRID_CELL_SIZE * 8),
            content: ''
        });
    });

    

    // --- Icon and Dialog Button Handlers ---
    settingsIcon.addEventListener('click', () => {
        hideContextMenu();
        closeAllMenus();
        settingsOverlay.classList.remove('hidden');
    });
    settingsCloseBtn.addEventListener('click', () => settingsOverlay.classList.add('hidden'));
    resetIcon.addEventListener('click', () => {
        hideContextMenu();
        closeAllMenus();
        resetApp();
    });
    confirmOkBtn.addEventListener('click', performReset);
    confirmCancelBtn.addEventListener('click', () => confirmOverlay.classList.add('hidden'));
    aboutCloseBtn.addEventListener('click', () => aboutOverlay.classList.add('hidden'));

    // --- Settings Input Handlers ---
    gridSizeInput.addEventListener('input', () => { settings.gridSize = parseInt(gridSizeInput.value); applySettings(); });
    checkerSizeInput.addEventListener('input', () => { settings.checkerSize = parseInt(checkerSizeInput.value); applySettings(); });
    fontSizeInput.addEventListener('input', () => { settings.fontSize = parseInt(fontSizeInput.value); applySettings(); });
    gridSizeInput.addEventListener('change', saveSettings);
    checkerSizeInput.addEventListener('change', saveSettings);
    fontSizeInput.addEventListener('change', saveSettings);

    darkModeToggle.addEventListener('change', () => {
        settings.darkMode = darkModeToggle.checked;
        localStorage.setItem('darkMode', settings.darkMode);
        document.body.classList.toggle('dark-theme', settings.darkMode);
    });

    const loadViewPreferences = () => {
        const savedTheme = localStorage.getItem('grid-pinboard-theme') || 'default';
        setTheme(savedTheme); // Apply saved theme

        if (localStorage.getItem('grid-pinboard-grid-hidden') === 'true') {
            document.body.classList.add('grid-hidden');
        }
    };

    loadViewPreferences();
    loadSettings();
    loadNotes();
});
