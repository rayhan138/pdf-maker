import * as fabric from 'fabric';
import { jsPDF } from 'jspdf';
import Sortable from 'sortablejs';
import { save } from '@tauri-apps/plugin-dialog';
import { writeFile } from '@tauri-apps/plugin-fs';
import { createClient } from '@supabase/supabase-js';
import './style.css';

// Pro Licensing Setup
const SUPABASE_URL = 'https://hckobbxlaxxbbhfiinrq.supabase.co';
const SUPABASE_KEY = 'sb_publishable_-_dbuj7K578jvUDrm82qiA_1LYdqHEz';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

let isPro = localStorage.getItem('pdf_maker_pro_license') === 'true';

const PAGE_SIZES = {
    'a4': { width: 794, height: 1123 },
    'a5': { width: 559, height: 794 },
    'a6': { width: 397, height: 559 },
    'letter': { width: 816, height: 1056 },
    'legal': { width: 816, height: 1344 }
};

const drawCursor = `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" stroke="white" stroke-width="2" fill="none"/><circle cx="12" cy="12" r="7" stroke="black" stroke-width="2" fill="none"/></svg>') 12 12, crosshair`;

let pages = []; // { canvas, size, id, orientation, margins, history, historyIndex, isHistoryUpdating }
let activePageIndex = -1;
let currentZoom = 1;
let selectedObject = null;
let currentTool = 'select'; // select, hand, draw

// Global Settings
let defaultOrientation = 'portrait';
let exportQuality = 'high';

// DOM Elements
const workspace = document.getElementById('workspace-bg');
const workspaceScroll = document.getElementById('workspace');
const pagesList = document.getElementById('pages-list');
const filmstripScroll = document.getElementById('filmstrip-scroll');
const addPageBtn = document.getElementById('add-page-btn');
const imageUpload = document.getElementById('image-upload');
const batchUpload = document.getElementById('batch-upload');
const exportPdfBtn = document.getElementById('export-pdf-btn');
const topPageSizeSelect = document.getElementById('top-page-size');

const footerTotalPages = document.getElementById('footer-total-pages');
const footerPageSize = document.getElementById('footer-page-size');

// Zoom Elements
const zoomInBtn = document.getElementById('zoom-in-btn');
const zoomOutBtn = document.getElementById('zoom-out-btn');
const zoomLabel = document.getElementById('zoom-label');
const zoomSlider = document.querySelector('.zoom-slider-input');

// Properties Panel
const propertiesTitle = document.getElementById('properties-title');
const pageProperties = document.getElementById('page-properties');
const imageProperties = document.getElementById('image-properties');

const propPageSize = document.getElementById('prop-page-size');
const propPageBg = document.getElementById('prop-page-bg');
const propOrientBtns = document.querySelectorAll('.toggle-btn[data-orient]');

const propImgX = document.getElementById('prop-img-x');
const propImgY = document.getElementById('prop-img-y');
const propImgW = document.getElementById('prop-img-w');
const propImgH = document.getElementById('prop-img-h');
const propImgOpacity = document.getElementById('prop-img-opacity');
const propImgDelete = document.getElementById('prop-img-delete');

// Nav & Tools
const navBtns = document.querySelectorAll('.nav-btn');
const leftTabs = document.querySelectorAll('.left-tab');
const toggleLeftBtn = document.getElementById('toggle-left-panel');
const toggleBottomBtn = document.getElementById('toggle-bottom-panel');
const leftPanel = document.querySelector('.left-panel');
const filmstripPanel = document.querySelector('.filmstrip-panel');
const toolHandBtn = document.getElementById('tool-hand');
const toolSelectBtn = document.getElementById('tool-select');
const toolShapeBtn = document.getElementById('tool-shape');
const toolImageBtn = document.getElementById('tool-image');
const toolBatchBtn = document.getElementById('tool-batch');

const btnUndo = document.getElementById('btn-undo');
const btnRedo = document.getElementById('btn-redo');

const addHeadingBtn = document.getElementById('add-heading-btn');
const addBodyTextBtn = document.getElementById('add-body-text-btn');
const shapeBtns = document.querySelectorAll('.shape-btn');
const drawBrushSize = document.getElementById('draw-brush-size');
const drawBrushColor = document.getElementById('draw-brush-color');

// Margins & Views
const marginTop = document.getElementById('margin-top');
const marginBottom = document.getElementById('margin-bottom');
const marginLeft = document.getElementById('margin-left');
const marginRight = document.getElementById('margin-right');

// Pro Upgrade Modal DOM
const proModal = document.getElementById('pro-modal');
const btnCloseModal = document.getElementById('btn-close-modal');
const btnUnlockApp = document.getElementById('btn-unlock-app');
const licenseKeyInput = document.getElementById('license-key-input');
const licenseError = document.getElementById('license-error');

function showProModal() {
    proModal.classList.remove('hidden');
    licenseError.classList.add('hidden');
}

function hideProModal() {
    proModal.classList.add('hidden');
}

btnCloseModal.addEventListener('click', hideProModal);

btnUnlockApp.addEventListener('click', async () => {
    const key = licenseKeyInput.value.trim();
    if (!key) return;

    btnUnlockApp.disabled = true;
    btnUnlockApp.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Verifying...';
    licenseError.classList.add('hidden');

    try {
        // Check if key exists and is not used
        const { data, error } = await supabase
            .from('licenses')
            .select('*')
            .eq('key', key)
            .eq('is_used', false)
            .single();

        if (error || !data) {
            throw new Error('Invalid or used key');
        }

        // Mark key as used
        const { error: updateError } = await supabase
            .from('licenses')
            .update({ is_used: true })
            .eq('key', key);

        if (updateError) throw new Error('Failed to activate key');

        // Success! Unlock the app
        isPro = true;
        localStorage.setItem('pdf_maker_pro_license', 'true');
        hideProModal();
        alert('App successfully unlocked to Pro!');
    } catch (err) {
        licenseError.classList.remove('hidden');
    } finally {
        btnUnlockApp.disabled = false;
        btnUnlockApp.innerHTML = '<i class="fa-solid fa-key"></i> Unlock App';
    }
});

// Init
addPage('a4');

if (pagesList) {
    Sortable.create(pagesList, {
        animation: 150,
        forceFallback: true, // Bypasses native HTML5 drag (Crucial for Tauri)
        fallbackOnBody: true,
        onEnd: function (evt) {
            if (evt.oldIndex !== evt.newIndex) {
                reorderPages(evt.oldIndex, evt.newIndex);
            }
        }
    });
}

if (filmstripScroll) {
    Sortable.create(filmstripScroll, {
        animation: 150,
        filter: '.filmstrip-add-btn',
        forceFallback: true, // Bypasses native HTML5 drag (Crucial for Tauri)
        fallbackOnBody: true,
        onEnd: function (evt) {
            if (evt.oldIndex !== evt.newIndex) {
                reorderPages(evt.oldIndex, evt.newIndex);
            }
        }
    });
}

// Listeners
addPageBtn.addEventListener('click', () => addPage(topPageSizeSelect.value || 'a4', false, activePageIndex !== -1 ? activePageIndex + 1 : -1));
if(imageUpload) imageUpload.addEventListener('change', handleImageUpload);
if(batchUpload) batchUpload.addEventListener('change', handleBatchUpload);
exportPdfBtn.addEventListener('click', exportToPDF);
workspaceScroll.addEventListener('dragover', e => e.preventDefault());
workspaceScroll.addEventListener('drop', handleDrop);

zoomInBtn.addEventListener('click', () => setZoom(Math.min(2, currentZoom + 0.1)));
zoomOutBtn.addEventListener('click', () => setZoom(Math.max(0.2, currentZoom - 0.1)));
zoomSlider.addEventListener('input', (e) => setZoom(e.target.value / 100));

// Settings Listeners
document.getElementById('setting-default-orientation').addEventListener('change', e => defaultOrientation = e.target.value);
document.getElementById('setting-export-quality').addEventListener('change', e => exportQuality = e.target.value);
document.getElementById('setting-show-margins').addEventListener('change', e => {
    document.querySelector('.app-container').classList.toggle('hide-margins', !e.target.checked);
});

// Tabs Logic
navBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        navBtns.forEach(b => b.classList.remove('active-nav'));
        btn.classList.add('active-nav');
        
        leftTabs.forEach(tab => tab.classList.remove('active-tab'));
        const targetTab = document.getElementById(`tab-${btn.dataset.tab}`);
        if(targetTab) targetTab.classList.add('active-tab');

        if (btn.dataset.tab === 'draw') {
            setTool('draw');
        } else if (currentTool === 'draw') {
            setTool('select');
        }
    });
});

// Top Tools Logic
function setTool(toolName) {
    currentTool = toolName;
    if(toolHandBtn) toolHandBtn.classList.toggle('active-blue', toolName === 'hand');
    if(toolSelectBtn) toolSelectBtn.classList.toggle('active-blue', toolName === 'select');

    pages.forEach(p => {
        if(toolName === 'hand') {
            p.canvas.defaultCursor = 'grab';
            p.canvas.isDrawingMode = false;
            p.canvas.selection = false;
            p.canvas.forEachObject(o => o.selectable = false);
        } else if (toolName === 'draw') {
            p.canvas.defaultCursor = drawCursor;
            p.canvas.isDrawingMode = true;
            p.canvas.selection = false;
            p.canvas.forEachObject(o => o.selectable = false);
            updateBrush(p.canvas);
        } else {
            p.canvas.defaultCursor = 'default';
            p.canvas.isDrawingMode = false;
            p.canvas.selection = true;
            p.canvas.forEachObject(o => o.selectable = true);
        }
    });
}
if(toolHandBtn) toolHandBtn.addEventListener('click', () => setTool('hand'));
if(toolSelectBtn) toolSelectBtn.addEventListener('click', () => setTool('select'));
if(toolImageBtn) toolImageBtn.addEventListener('click', () => imageUpload.click());
if(toolBatchBtn) toolBatchBtn.addEventListener('click', () => batchUpload.click());
if(toolShapeBtn) toolShapeBtn.addEventListener('click', () => addShape('rect'));

if(toggleLeftBtn && leftPanel) {
    toggleLeftBtn.addEventListener('click', () => {
        leftPanel.classList.toggle('collapsed');
        const appContainer = document.querySelector('.app-container');
        appContainer.classList.toggle('left-collapsed');
        const icon = toggleLeftBtn.querySelector('i');
        if (leftPanel.classList.contains('collapsed')) {
            icon.classList.replace('fa-chevron-left', 'fa-chevron-right');
        } else {
            icon.classList.replace('fa-chevron-right', 'fa-chevron-left');
        }
    });
}
if(toggleBottomBtn && filmstripPanel) {
    // Initial position fix
    toggleBottomBtn.style.bottom = "140px";
    toggleBottomBtn.addEventListener('click', () => {
        filmstripPanel.classList.toggle('collapsed');
        const icon = toggleBottomBtn.querySelector('i');
        if (filmstripPanel.classList.contains('collapsed')) {
            icon.classList.replace('fa-chevron-down', 'fa-chevron-up');
            toggleBottomBtn.style.bottom = "0";
        } else {
            icon.classList.replace('fa-chevron-up', 'fa-chevron-down');
            toggleBottomBtn.style.bottom = "140px";
        }
    });
}

// Filmstrip Arrow Scrolling & Auto-scroll on drag
const filmstripArrows = document.querySelectorAll('.filmstrip-arrow');
if (filmstripScroll && filmstripArrows.length === 2) {
    filmstripArrows[0].addEventListener('click', () => {
        filmstripScroll.scrollBy({ left: -300, behavior: 'smooth' });
    });
    filmstripArrows[1].addEventListener('click', () => {
        filmstripScroll.scrollBy({ left: 300, behavior: 'smooth' });
    });
}

let scrollDirection = 0;
let isDragScrolling = false;

function dragScrollLoop() {
    if (isDragScrolling) {
        filmstripScroll.scrollBy({ left: scrollDirection });
        requestAnimationFrame(dragScrollLoop);
    }
}

if (filmstripScroll) {
    filmstripScroll.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (e.dataTransfer) {
            e.dataTransfer.dropEffect = 'move';
        }
        const rect = filmstripScroll.getBoundingClientRect();
        const x = e.clientX - rect.left;
        
        if (x < 60) {
            scrollDirection = -10;
            if (!isDragScrolling) { isDragScrolling = true; dragScrollLoop(); }
        } else if (x > rect.width - 60) {
            scrollDirection = 10;
            if (!isDragScrolling) { isDragScrolling = true; dragScrollLoop(); }
        } else {
            isDragScrolling = false;
        }
    });
    const stopScroll = () => { isDragScrolling = false; };
    filmstripScroll.addEventListener('dragleave', stopScroll);
    filmstripScroll.addEventListener('drop', stopScroll);
    window.addEventListener('dragend', stopScroll);
    
    // Mouse wheel horizontal scrolling
    filmstripScroll.addEventListener('wheel', (e) => {
        if (e.deltaY !== 0) {
            e.preventDefault();
            filmstripScroll.scrollBy({ left: e.deltaY > 0 ? 50 : -50 });
        }
    });
}

// Workspace Panning (Hand Tool) with Momentum
let isWorkspaceDragging = false;
let startX, startY, scrollLeft, scrollTop;
let velX = 0, velY = 0;
let lastX, lastY, lastTime;
let momentumId = null;

workspaceScroll.addEventListener('mousedown', (e) => {
    if(currentTool === 'hand') {
        isWorkspaceDragging = true;
        startX = e.pageX - workspaceScroll.offsetLeft;
        startY = e.pageY - workspaceScroll.offsetTop;
        scrollLeft = workspaceScroll.scrollLeft;
        scrollTop = workspaceScroll.scrollTop;
        
        lastX = e.pageX;
        lastY = e.pageY;
        lastTime = performance.now();
        velX = 0;
        velY = 0;
        
        cancelAnimationFrame(momentumId);
    }
});

workspaceScroll.addEventListener('mousemove', (e) => {
    if(!isWorkspaceDragging) return;
    e.preventDefault();
    const x = e.pageX - workspaceScroll.offsetLeft;
    const y = e.pageY - workspaceScroll.offsetTop;
    
    const now = performance.now();
    const dt = now - lastTime;
    if (dt > 0) {
        const currentVelX = ((e.pageX - lastX) / dt) * 35;
        const currentVelY = ((e.pageY - lastY) / dt) * 35;
        velX = velX * 0.4 + currentVelX * 0.6;
        velY = velY * 0.4 + currentVelY * 0.6;
    }
    lastX = e.pageX;
    lastY = e.pageY;
    lastTime = now;
    
    const walkX = (x - startX) * 1.5; 
    const walkY = (y - startY) * 1.5;
    workspaceScroll.scrollLeft = scrollLeft - walkX;
    workspaceScroll.scrollTop = scrollTop - walkY;
});

window.addEventListener('mouseup', () => { 
    if (isWorkspaceDragging) {
        isWorkspaceDragging = false;
        const applyMomentum = () => {
            if (Math.abs(velX) > 0.5 || Math.abs(velY) > 0.5) {
                workspaceScroll.scrollLeft -= velX;
                workspaceScroll.scrollTop -= velY;
                
                // Friction coefficient
                velX *= 0.92;
                velY *= 0.92;
                
                momentumId = requestAnimationFrame(applyMomentum);
            }
        };
        momentumId = requestAnimationFrame(applyMomentum);
    }
});

// Undo / Redo History
function savePageState(pageIndex) {
    const page = pages[pageIndex];
    if (page.isHistoryUpdating) return;
    
    // Generate and cache thumbnail efficiently
    try {
        page.thumbUrl = page.canvas.toDataURL({ format: 'jpeg', quality: 0.3, multiplier: 0.1 });
    } catch(e) {}
    
    const json = JSON.stringify(page.canvas.toJSON());
    
    // If not at the end of history, truncate the future
    if (page.historyIndex < page.history.length - 1) {
        page.history = page.history.slice(0, page.historyIndex + 1);
    }
    
    page.history.push(json);
    page.historyIndex++;
}

function undo() {
    if (activePageIndex === -1) return;
    const p = pages[activePageIndex];
    if (p.historyIndex > 0) {
        p.isHistoryUpdating = true;
        p.historyIndex--;
        p.canvas.loadFromJSON(p.history[p.historyIndex], () => {
            p.canvas.renderAll();
            p.isHistoryUpdating = false;
        });
    }
}

function redo() {
    if (activePageIndex === -1) return;
    const p = pages[activePageIndex];
    if (p.historyIndex < p.history.length - 1) {
        p.isHistoryUpdating = true;
        p.historyIndex++;
        p.canvas.loadFromJSON(p.history[p.historyIndex], () => {
            p.canvas.renderAll();
            p.isHistoryUpdating = false;
        });
    }
}

if(btnUndo) btnUndo.addEventListener('click', undo);
if(btnRedo) btnRedo.addEventListener('click', redo);

// Text Logic
if(addHeadingBtn) addHeadingBtn.addEventListener('click', () => addText('Heading', 48, 600));
if(addBodyTextBtn) addBodyTextBtn.addEventListener('click', () => addText('Type your text here', 24, 400));

function addText(text, size, weight) {
    if (activePageIndex === -1) return;
    const canvas = pages[activePageIndex].canvas;
    const t = new fabric.IText(text, {
        left: (canvas.width / currentZoom) / 2,
        top: (canvas.height / currentZoom) / 2,
        fontSize: size,
        fontWeight: weight,
        fontFamily: 'Inter',
        fill: '#000000',
        originX: 'center',
        originY: 'center',
        objectCaching: false
    });
    canvas.add(t);
    canvas.setActiveObject(t);
    if(currentTool === 'hand') setTool('select');
}

// Shape Logic
if(shapeBtns) shapeBtns.forEach(btn => {
    btn.addEventListener('click', () => addShape(btn.dataset.shape));
});

function addShape(type) {
    if (activePageIndex === -1) return;
    const canvas = pages[activePageIndex].canvas;
    let shape;
    const commonProps = {
        left: (canvas.width / currentZoom) / 2, 
        top: (canvas.height / currentZoom) / 2,
        fill: '#3b82f6', originX: 'center', originY: 'center', objectCaching: false
    };
    if (type === 'rect') {
        shape = new fabric.Rect({ ...commonProps, width: 100, height: 100 });
    } else if (type === 'circle') {
        shape = new fabric.Circle({ ...commonProps, radius: 50 });
    } else if (type === 'triangle') {
        shape = new fabric.Triangle({ ...commonProps, width: 100, height: 100 });
    }
    if(shape) {
        canvas.add(shape);
        canvas.setActiveObject(shape);
        if(currentTool === 'hand') setTool('select');
    }
}

// Draw Logic
function updateBrush(canvasToUpdate = null) {
    const color = drawBrushColor ? drawBrushColor.value : '#000000';
    const width = drawBrushSize ? parseInt(drawBrushSize.value, 10) : 5;
    
    if (canvasToUpdate) {
        if(canvasToUpdate.freeDrawingBrush) {
            canvasToUpdate.freeDrawingBrush.color = color;
            canvasToUpdate.freeDrawingBrush.width = width;
        }
    } else {
        pages.forEach(p => {
            if(p.canvas.freeDrawingBrush) {
                p.canvas.freeDrawingBrush.color = color;
                p.canvas.freeDrawingBrush.width = width;
            }
        });
    }
}
if(drawBrushSize) drawBrushSize.addEventListener('input', () => updateBrush());
if(drawBrushColor) drawBrushColor.addEventListener('input', (e) => {
    e.target.parentElement.nextElementSibling.value = e.target.value.toUpperCase();
    updateBrush();
});

// Margins Logic
function updatePageMargins() {
    if(activePageIndex < 0 || activePageIndex >= pages.length) return;
    
    pages[activePageIndex].margins = {
        top: marginTop.value, bottom: marginBottom.value, left: marginLeft.value, right: marginRight.value
    };
    
    const container = document.querySelector(`.page-container[data-index="${activePageIndex}"] .page-inner-margin`);
    if(container) {
        container.style.top = `${marginTop.value}mm`;
        container.style.bottom = `${marginBottom.value}mm`;
        container.style.left = `${marginLeft.value}mm`;
        container.style.right = `${marginRight.value}mm`;
    }
}
[marginTop, marginBottom, marginLeft, marginRight].forEach(input => {
    if(input) input.addEventListener('input', updatePageMargins);
});

function applyMarginsToDOM(index) {
    const m = pages[index].margins;
    const container = document.querySelector(`.page-container[data-index="${index}"] .page-inner-margin`);
    if(container) {
        container.style.top = `${m.top}mm`;
        container.style.bottom = `${m.bottom}mm`;
        container.style.left = `${m.left}mm`;
        container.style.right = `${m.right}mm`;
    }
}


// Properties Listeners
propPageSize.addEventListener('change', (e) => {
    if (activePageIndex !== -1) changePageSize(activePageIndex, e.target.value);
});
propPageBg.addEventListener('input', (e) => {
    if (activePageIndex !== -1) {
        pages[activePageIndex].canvas.backgroundColor = e.target.value;
        pages[activePageIndex].canvas.renderAll();
        e.target.parentElement.nextElementSibling.value = e.target.value.toUpperCase();
        savePageState(activePageIndex);
    }
});
propOrientBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        if (activePageIndex === -1) return;
        propOrientBtns.forEach(b => b.classList.remove('active-blue-bg'));
        btn.classList.add('active-blue-bg');
        changePageOrientation(activePageIndex, btn.dataset.orient);
    });
});

// Image Properties Listeners
function updateSelectedObjectProp(prop, value) {
    if (selectedObject && activePageIndex !== -1) {
        if (prop === 'opacity') {
            selectedObject.set(prop, value / 100);
        } else {
            selectedObject.set(prop, value);
        }
        pages[activePageIndex].canvas.renderAll();
        savePageState(activePageIndex);
    }
}
propImgX.addEventListener('input', e => updateSelectedObjectProp('left', parseFloat(e.target.value) || 0));
propImgY.addEventListener('input', e => updateSelectedObjectProp('top', parseFloat(e.target.value) || 0));
propImgW.addEventListener('input', e => {
    if(selectedObject && parseFloat(e.target.value)) {
        selectedObject.scaleToWidth(parseFloat(e.target.value));
        pages[activePageIndex].canvas.renderAll();
        savePageState(activePageIndex);
    }
});
propImgH.addEventListener('input', e => {
    if(selectedObject && parseFloat(e.target.value)) {
        selectedObject.scaleToHeight(parseFloat(e.target.value));
        pages[activePageIndex].canvas.renderAll();
        savePageState(activePageIndex);
    }
});
propImgOpacity.addEventListener('input', e => updateSelectedObjectProp('opacity', parseFloat(e.target.value)));
propImgDelete.addEventListener('click', () => {
    if (activePageIndex !== -1) {
        const canvas = pages[activePageIndex].canvas;
        const activeObjects = canvas.getActiveObjects();
        if (activeObjects.length) {
            activeObjects.forEach(obj => canvas.remove(obj));
            canvas.discardActiveObject();
            canvas.renderAll();
            selectedObject = null;
            updatePropertiesPanel();
            savePageState(activePageIndex);
        }
    }
});

// Key bindings
window.addEventListener('keydown', (e) => {
    // Undo/Redo
    if (e.ctrlKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo(); else undo();
        return;
    }
    if (e.ctrlKey && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
    }
    
    if (selectedObject && selectedObject.isEditing) return;

    if ((e.key === 'Delete' || e.key === 'Backspace') && selectedObject && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
        propImgDelete.click();
    }
    if (e.ctrlKey && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        zoomInBtn.click();
    }
    if (e.ctrlKey && e.key === '-') {
        e.preventDefault();
        zoomOutBtn.click();
    }
});

function setZoom(level) {
    currentZoom = level;
    zoomLabel.textContent = `${Math.round(level * 100)}%`;
    zoomSlider.value = Math.round(level * 100);
    
    pages.forEach((p, index) => {
        applySizeToCanvas(index);
    });
}

function applySizeToCanvas(index) {
    const p = pages[index];
    const sizeInfo = PAGE_SIZES[p.size];
    let w = sizeInfo.width;
    let h = sizeInfo.height;
    
    if (p.orientation === 'landscape') {
        w = sizeInfo.height;
        h = sizeInfo.width;
    }
    
    p.canvas.setZoom(currentZoom);
    p.canvas.setDimensions({ width: w * currentZoom, height: h * currentZoom });
    
    const container = document.querySelector(`.page-container[data-index="${index}"]`);
    if (container) {
        container.style.width = `${w * currentZoom}px`;
        container.style.height = `${h * currentZoom}px`;
    }
    
    const thumbCanvas = document.querySelector(`.page-thumbnail[data-index="${index}"] .thumb-canvas`);
    if (thumbCanvas) thumbCanvas.style.aspectRatio = `${w} / ${h}`;
    
    const filmCanvas = document.querySelector(`.film-thumb[data-index="${index}"] .film-canvas`);
    if (filmCanvas) filmCanvas.style.aspectRatio = `${w} / ${h}`;
}

function addPage(sizeKey, skipUpdate = false, insertAt = -1) {
    if (!isPro && pages.length >= 3) {
        showProModal();
        return false;
    }

    const sizeInfo = PAGE_SIZES[sizeKey] || PAGE_SIZES['a4'];
    
    let targetIndex = pages.length;
    if (insertAt >= 0 && insertAt <= pages.length) {
        targetIndex = insertAt;
    }
    
    const pageContainer = document.createElement('div');
    pageContainer.className = 'page-container';
    
    const canvasElement = document.createElement('canvas');
    canvasElement.id = `canvas-${Date.now()}`;
    pageContainer.appendChild(canvasElement);
    
    const innerMargin = document.createElement('div');
    innerMargin.className = 'page-inner-margin';
    pageContainer.appendChild(innerMargin);

    const actionCol = document.createElement('div');
    actionCol.className = 'page-actions-col';
    actionCol.innerHTML = `
        <span class="page-actions-title">Page<br>Actions</span>
        <button class="action-circle btn-blue" title="Add Page"><i class="fa-solid fa-plus"></i></button>
        <button class="action-circle btn-orange" title="Clear Page"><i class="fa-solid fa-eraser"></i></button>
        <button class="action-circle btn-red" title="Delete Page"><i class="fa-solid fa-trash"></i></button>
    `;
    pageContainer.appendChild(actionCol);

    actionCol.querySelector('.btn-blue').onclick = (e) => { 
        e.stopPropagation(); 
        const currentIdx = pages.findIndex(p => p.id === canvasElement.id);
        addPage(topPageSizeSelect.value || 'a4', false, currentIdx + 1); 
    };
    actionCol.querySelector('.btn-orange').onclick = (e) => { 
        e.stopPropagation(); 
        const currentIdx = pages.findIndex(p => p.id === canvasElement.id);
        pages[currentIdx].canvas.clear(); 
        pages[currentIdx].canvas.backgroundColor = '#ffffff'; 
        pages[currentIdx].canvas.renderAll(); 
        savePageState(currentIdx);
    };
    actionCol.querySelector('.btn-red').onclick = (e) => { 
        e.stopPropagation(); 
        const currentIdx = pages.findIndex(p => p.id === canvasElement.id);
        deletePage(currentIdx);
    };

    const workspaceBg = document.getElementById('workspace-bg');
    if (targetIndex < workspaceBg.children.length) {
        workspaceBg.insertBefore(pageContainer, workspaceBg.children[targetIndex]);
    } else {
        workspaceBg.appendChild(pageContainer);
    }

    const canvas = new fabric.Canvas(canvasElement.id, {
        backgroundColor: '#ffffff'
    });
    canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);

    const pageObj = { 
        canvas, size: sizeKey, orientation: defaultOrientation, id: canvasElement.id,
        margins: { top: 10, bottom: 10, left: 10, right: 10 },
        history: [], historyIndex: -1, isHistoryUpdating: false, thumbUrl: ''
    };
    
    if (targetIndex < pages.length) {
        pages.splice(targetIndex, 0, pageObj);
    } else {
        pages.push(pageObj);
    }
    
    // Re-index all page containers in DOM
    document.querySelectorAll('.page-container').forEach((el, i) => el.dataset.index = i);
    
    applySizeToCanvas(targetIndex);
    applyMarginsToDOM(targetIndex);
    
    if (!skipUpdate) {
        updateThumbnails();
    }
    
    pageContainer.addEventListener('mousedown', () => {
        const currentIdx = pages.findIndex(p => p.id === canvasElement.id);
        setActivePage(currentIdx);
    });
    canvas.on('mouse:down', () => {
        const currentIdx = pages.findIndex(p => p.id === canvasElement.id);
        setActivePage(currentIdx);
    });
    
    canvas.on('selection:created', (e) => {
        const currentIdx = pages.findIndex(p => p.id === canvasElement.id);
        handleSelection(e.selected[0], currentIdx);
    });
    canvas.on('selection:updated', (e) => {
        const currentIdx = pages.findIndex(p => p.id === canvasElement.id);
        handleSelection(e.selected[0], currentIdx);
    });
    canvas.on('selection:cleared', () => {
        const currentIdx = pages.findIndex(p => p.id === canvasElement.id);
        handleSelection(null, currentIdx);
    });
    
    canvas.on('object:moving', updateImagePropertiesFields);
    canvas.on('object:scaling', updateImagePropertiesFields);
    canvas.on('object:rotating', updateImagePropertiesFields);

    canvas.on('object:added', () => {
        const idx = pages.findIndex(p => p.id === canvasElement.id);
        savePageState(idx);
        updateSingleThumbnail(idx);
    });
    canvas.on('object:removed', () => {
        const idx = pages.findIndex(p => p.id === canvasElement.id);
        savePageState(idx);
        updateSingleThumbnail(idx);
    });
    canvas.on('object:modified', () => {
        const idx = pages.findIndex(p => p.id === canvasElement.id);
        savePageState(idx);
        updateSingleThumbnail(idx);
    });
    
    savePageState(targetIndex); // Initial state
    setTool(currentTool); // Ensure new canvas adopts current tool

    if (!skipUpdate) {
        setActivePage(targetIndex);
        updateThumbnails();
        setTimeout(() => pageContainer.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
    }
    return true;
}

function deletePage(index) {
    if (pages.length <= 1) return alert("You must have at least one page.");
    if (index < 0 || index >= pages.length) return;
    
    const container = document.querySelector(`.page-container[data-index="${index}"]`);
    if (container) container.remove();
    
    pages[index].canvas.dispose();
    pages.splice(index, 1);
    
    document.querySelectorAll('.page-container').forEach((el, newIdx) => el.dataset.index = newIdx);
    
    if (activePageIndex === index) {
        setActivePage(Math.max(0, index - 1));
    } else if (activePageIndex > index) {
        activePageIndex--;
    }
    updateThumbnails();
}

function changePageSize(index, sizeKey) {
    if (!PAGE_SIZES[sizeKey]) return;
    pages[index].size = sizeKey;
    applySizeToCanvas(index);
    updateThumbnails();
}

function changePageOrientation(index, orient) {
    pages[index].orientation = orient;
    applySizeToCanvas(index);
    updateThumbnails();
}

function setActivePage(index) {
    if (index < 0 || index >= pages.length) return;
    activePageIndex = index;
    
    document.querySelectorAll('.page-container').forEach((el, i) => { el.classList.toggle('active', i === index); });
    document.querySelectorAll('.page-thumbnail').forEach((el, i) => { el.classList.toggle('active', i === index); });
    document.querySelectorAll('.film-thumb').forEach((el, i) => { el.classList.toggle('active', i === index); });
    
    const p = pages[index];
    propPageSize.value = p.size;
    
    propOrientBtns.forEach(btn => {
        btn.classList.toggle('active-blue-bg', btn.dataset.orient === p.orientation);
    });

    if (typeof p.canvas.backgroundColor === 'string') {
        propPageBg.value = p.canvas.backgroundColor;
        propPageBg.parentElement.nextElementSibling.value = propPageBg.value.toUpperCase();
    }
    
    if (marginTop && p.margins) marginTop.value = p.margins.top;
    if (marginBottom && p.margins) marginBottom.value = p.margins.bottom;
    if (marginLeft && p.margins) marginLeft.value = p.margins.left;
    if (marginRight && p.margins) marginRight.value = p.margins.right;

    const sizeInfo = PAGE_SIZES[p.size];
    footerTotalPages.textContent = pages.length;
    footerPageSize.textContent = `${p.size.toUpperCase()} (${Math.round(sizeInfo.width * 0.264583)} x ${Math.round(sizeInfo.height * 0.264583)} mm)`;
    
    if (!selectedObject) updatePropertiesPanel();
}

function handleSelection(obj, pageIndex) {
    if (activePageIndex !== pageIndex) setActivePage(pageIndex);
    selectedObject = obj;
    updatePropertiesPanel();
}

function updatePropertiesPanel() {
    if (selectedObject) {
        propertiesTitle.textContent = selectedObject.type === 'i-text' ? 'Text Properties' : 
                                      selectedObject.type === 'image' ? 'Image Properties' : 'Shape Properties';
        pageProperties.classList.remove('active');
        imageProperties.classList.add('active');
        updateImagePropertiesFields();
    } else {
        propertiesTitle.textContent = 'Page Properties';
        imageProperties.classList.remove('active');
        pageProperties.classList.add('active');
    }
}

function updateImagePropertiesFields() {
    if (!selectedObject) return;
    propImgX.value = Math.round(selectedObject.left);
    propImgY.value = Math.round(selectedObject.top);
    propImgW.value = Math.round(selectedObject.getScaledWidth());
    propImgH.value = Math.round(selectedObject.getScaledHeight());
    propImgOpacity.value = Math.round((selectedObject.opacity !== undefined ? selectedObject.opacity : 1) * 100);
}

function updateSingleThumbnail(index) {
    if (index < 0 || index >= pages.length) return;
    const p = pages[index];
    const thumbCanvas = document.querySelector(`.page-thumbnail[data-index="${index}"] .thumb-canvas`);
    if (thumbCanvas) thumbCanvas.src = p.thumbUrl || '';
    const filmCanvas = document.querySelector(`.film-thumb[data-index="${index}"] .film-canvas`);
    if (filmCanvas) filmCanvas.src = p.thumbUrl || '';
}

function reorderPages(fromIndex, toIndex) {
    if (fromIndex < 0 || fromIndex >= pages.length || toIndex < 0 || toIndex >= pages.length || fromIndex === toIndex) return;

    // Move in data array
    const [movedPage] = pages.splice(fromIndex, 1);
    pages.splice(toIndex, 0, movedPage);

    // Move DOM containers
    const workspaceBg = document.getElementById('workspace-bg');
    pages.forEach((p, idx) => {
        const canvasEl = document.getElementById(p.id);
        if (canvasEl) {
            const pageCont = canvasEl.closest('.page-container');
            if (pageCont) {
                pageCont.dataset.index = idx;
                workspaceBg.appendChild(pageCont);
            }
        }
    });

    // Update active index
    if (activePageIndex === fromIndex) {
        activePageIndex = toIndex;
    } else if (activePageIndex > fromIndex && activePageIndex <= toIndex) {
        activePageIndex--;
    } else if (activePageIndex < fromIndex && activePageIndex >= toIndex) {
        activePageIndex++;
    }

    updateThumbnails();
}

function updateThumbnails() {
    pagesList.innerHTML = '';
    
    const oldAddBtn = document.querySelector('.filmstrip-add-btn');
    document.querySelectorAll('.film-thumb').forEach(el => el.remove());

    pages.forEach((p, i) => {
        const sizeInfo = PAGE_SIZES[p.size];
        let w = sizeInfo.width;
        let h = sizeInfo.height;
        if(p.orientation === 'landscape') { w = sizeInfo.height; h = sizeInfo.width; }
        
        // Sidebar thumb
        const thumb = document.createElement('div');
        thumb.className = `page-thumbnail ${i === activePageIndex ? 'active' : ''}`;
        thumb.dataset.index = i;
        if (!p.thumbUrl) {
            try { p.thumbUrl = p.canvas.toDataURL({ format: 'jpeg', quality: 0.3, multiplier: 0.1 }); } catch(e){}
        }
        thumb.innerHTML = `
            <div class="thumb-header">${i + 1}</div>
            <div class="thumb-canvas-wrapper">
                <img class="thumb-canvas" draggable="false" src="${p.thumbUrl || ''}" style="aspect-ratio: ${w} / ${h}; object-fit: contain;">
            </div>
            <div class="thumb-footer">
                <span>${p.size.toUpperCase()}</span>
                <i class="fa-solid fa-ellipsis-vertical"></i>
            </div>
        `;
        thumb.onclick = () => {
            setActivePage(i);
            document.querySelector(`.page-container[data-index="${i}"]`).scrollIntoView({ behavior: 'smooth', block: 'center' });
        };
        pagesList.appendChild(thumb);

        // Filmstrip thumb
        const filmThumb = document.createElement('div');
        filmThumb.className = `film-thumb ${i === activePageIndex ? 'active' : ''}`;
        filmThumb.dataset.index = i;
        filmThumb.innerHTML = `
            <div class="film-header">${i + 1}</div>
            <div class="film-canvas-wrap">
                <img class="film-canvas" draggable="false" src="${p.thumbUrl || ''}" style="aspect-ratio: ${w} / ${h}; object-fit: contain;">
            </div>
            <div class="film-footer">${p.size.toUpperCase()}</div>
        `;
        filmThumb.onclick = () => {
            setActivePage(i);
            document.querySelector(`.page-container[data-index="${i}"]`).scrollIntoView({ behavior: 'smooth', block: 'center' });
        };
        
        // SortableJS now handles Drag and Drop
        
        filmstripScroll.insertBefore(filmThumb, oldAddBtn);
    });

    footerTotalPages.textContent = pages.length;
}

function handleDrop(e) {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        processImageFile(e.dataTransfer.files[0]);
    }
}

function handleImageUpload(e) {
    const file = e.target.files[0];
    if (file) processImageFile(file);
    e.target.value = '';
}

function processImageFile(file) {
    if (!file.type.startsWith('image/')) return alert("Please select a valid image file.");

    const reader = new FileReader();
    reader.onload = function(f) {
        fabric.Image.fromURL(f.target.result).then((img) => {
            const activePage = pages[activePageIndex === -1 ? 0 : activePageIndex];
            const sizeInfo = PAGE_SIZES[activePage.size];
            
            let w = sizeInfo.width;
            let h = sizeInfo.height;
            if(activePage.orientation === 'landscape') { w = sizeInfo.height; h = sizeInfo.width; }
            
            const maxWidth = w * 0.8;
            const maxHeight = h * 0.8;
            
            if (img.width > maxWidth) img.scaleToWidth(maxWidth);
            if (img.height * img.scaleY > maxHeight) img.scaleToHeight(maxHeight);
            
            activePage.canvas.centerObject(img);
            img.set({ borderColor: '#3b82f6', cornerColor: '#3b82f6', cornerSize: 8, transparentCorners: false, objectCaching: false });

            activePage.canvas.add(img);
            activePage.canvas.setActiveObject(img);
            activePage.canvas.renderAll();
            if(currentTool === 'hand') setTool('select');
        }).catch(err => console.error("Error loading image:", err));
    };
    reader.readAsDataURL(file);
}

async function handleBatchUpload(e) {
    const files = Array.from(e.target.files).filter(f => f.type.startsWith('image/'));
    e.target.value = '';
    
    if (files.length === 0) return;
    
    // Sort files by name natively
    files.sort((a, b) => a.name.localeCompare(b.name, undefined, {numeric: true, sensitivity: 'base'}));
    
    let startPageIndex = pages.length;

    for (let i = 0; i < files.length; i++) {
        const file = files[i];
        
        let activePage;
        // Reuse the first page if it's completely blank and this is the first image being imported
        if (i === 0 && pages.length === 1 && pages[0].canvas.getObjects().length === 0 && pages[0].historyIndex <= 0) {
            activePage = pages[0];
            startPageIndex = 0;
        } else {
            const added = addPage(topPageSizeSelect.value || 'a4', true);
            if (!added) break; // Reached limit
            activePage = pages[pages.length - 1]; 
        }
        
        await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = function(f) {
                fabric.Image.fromURL(f.target.result).then((img) => {
                    const sizeInfo = PAGE_SIZES[activePage.size];
                    let w = sizeInfo.width;
                    let h = sizeInfo.height;
                    if(activePage.orientation === 'landscape') { w = sizeInfo.height; h = sizeInfo.width; }
                    
                    const maxWidth = w * 0.8;
                    const maxHeight = h * 0.8;
                    
                    if (img.width > maxWidth) img.scaleToWidth(maxWidth);
                    if (img.height * img.scaleY > maxHeight) img.scaleToHeight(maxHeight);
                    
                    activePage.canvas.centerObject(img);
                    img.set({ borderColor: '#3b82f6', cornerColor: '#3b82f6', cornerSize: 8, transparentCorners: false, objectCaching: false });
        
                    activePage.canvas.add(img);
                    activePage.canvas.renderAll();
                    const currentIdx = pages.findIndex(p => p.id === activePage.id);
                    savePageState(currentIdx); // Also generates thumbnail
                    
                    // Release memory
                    reader.onload = null;
                    resolve();
                }).catch(err => {
                    console.error("Error loading image:", err);
                    resolve();
                });
            };
            reader.readAsDataURL(file);
        });
        
        // Give the browser event loop a moment to breathe and GC!
        await new Promise(r => setTimeout(r, 20));
    }
    
    document.body.style.cursor = 'default';
    updateThumbnails();
    setActivePage(startPageIndex);
    setTimeout(() => {
        const container = document.querySelector(`.page-container[data-index="${startPageIndex}"]`);
        if (container) container.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
}

async function exportToPDF() {
    if (pages.length === 0) return;
    
    const originalText = exportPdfBtn.innerHTML;
    exportPdfBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Exporting...';
    
    await new Promise(resolve => setTimeout(resolve, 50));
    
    try {
        const firstSizeInfo = PAGE_SIZES[pages[0].size];
        let fw = firstSizeInfo.width;
        let fh = firstSizeInfo.height;
        if(pages[0].orientation === 'landscape') { fw = firstSizeInfo.height; fh = firstSizeInfo.width; }

        const pdf = new jsPDF({
            orientation: pages[0].orientation,
            unit: 'px',
            format: [fw, fh],
            hotfixes: ["px_scaling"]
        });

        for (let i = 0; i < pages.length; i++) {
            const p = pages[i];
            const sizeInfo = PAGE_SIZES[p.size];
            
            let w = sizeInfo.width;
            let h = sizeInfo.height;
            if(p.orientation === 'landscape') { w = sizeInfo.height; h = sizeInfo.width; }
            
            if (i > 0) pdf.addPage([w, h], p.orientation);
            
            p.canvas.discardActiveObject();
            const oldZoom = p.canvas.getZoom();
            p.canvas.setZoom(1);
            p.canvas.setDimensions({ width: w, height: h });
            p.canvas.renderAll();
            
            let qualityMultiplier = 3;
            let jpegQuality = 1.0;
            if (exportQuality === 'medium') {
                qualityMultiplier = 1.5;
                jpegQuality = 0.8;
            }
            
            const imgData = p.canvas.toDataURL({ format: 'jpeg', quality: jpegQuality, multiplier: qualityMultiplier });
            
            p.canvas.setZoom(oldZoom);
            p.canvas.setDimensions({ width: w * oldZoom, height: h * oldZoom });
            p.canvas.renderAll();
            
            pdf.addImage(imgData, 'JPEG', 0, 0, w, h);
        }
        try {
            const filePath = await save({
                filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
                defaultPath: 'my-document.pdf'
            });
            
            if (filePath) {
                const arrayBuffer = pdf.output('arraybuffer');
                await writeFile(filePath, new Uint8Array(arrayBuffer));
            }
        } catch (err) {
            // Fallback for regular web browsers
            console.warn("Native save failed or not in Tauri:", err);
            alert("Native Save Error: " + err.toString());
            pdf.save('my-document.pdf');
        }
    } catch (e) {
        console.error("PDF Export Error", e);
    } finally {
        exportPdfBtn.innerHTML = originalText;
    }
}
