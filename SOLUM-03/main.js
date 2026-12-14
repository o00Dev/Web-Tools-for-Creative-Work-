
import * as THREE from 'three';

import { OrbitControls }
    from 'three/addons/controls/OrbitControls.js';

import { GLTFLoader }
    from 'three/addons/loaders/GLTFLoader.js';

// =====================================
// HTML ELEMENTS
// =====================================

const viewport = document.getElementById('viewport');

const thumbnailPanel =
    document.getElementById('thumbnail-panel');

const thumbnailList =
    document.getElementById('thumbnail-list');

const loadingMessage =
    document.getElementById('loading-message');

const navButtons =
    document.querySelectorAll('.nav-btn');

const scrollUp =
    document.getElementById('scroll-up');

const scrollDown =
    document.getElementById('scroll-down');

// =====================================
// CONFIGURATOR STATE
// =====================================

let activeSection = 'shape';

let selectedUpper = 1;
let selectedSole = 1;

let currentUpper = null;
let currentSole = null;

let ready = false;

const modelCache = new Map();
const thumbnailCache = new Map();

const MODEL_COUNT = 8;

// =====================================
// MAIN SCENE
// =====================================

const scene = new THREE.Scene();

scene.background = new THREE.Color(0xffffff);

// =====================================
// CAMERA
// =====================================

const camera = new THREE.PerspectiveCamera(
    40,
    viewport.clientWidth / viewport.clientHeight,
    0.01,
    100
);

camera.position.set(0.6, 1, 4);

// =====================================
// MAIN RENDERER
// =====================================

const renderer = new THREE.WebGLRenderer({
    antialias: true
});

renderer.setPixelRatio(
    Math.min(window.devicePixelRatio, 2)
);

renderer.setSize(
    viewport.clientWidth,
    viewport.clientHeight
);

renderer.outputColorSpace =
    THREE.SRGBColorSpace;

renderer.toneMapping =
    THREE.ACESFilmicToneMapping;

renderer.toneMappingExposure = 1.0;

viewport.appendChild(renderer.domElement);

// =====================================
// ORBIT CONTROLS
// =====================================

const controls = new OrbitControls(
    camera,
    renderer.domElement
);

controls.enableDamping = true;
controls.dampingFactor = 0.08;

controls.enablePan = false;

controls.minDistance = 0.8;
controls.maxDistance = 10;

// =====================================
// LIGHTING
// =====================================

function addStudioLights(targetScene) {

    // Soft environmental lighting
    const ambient = new THREE.HemisphereLight(
        0xffffff,
        0x777777,
        0.8
    );

    targetScene.add(ambient);

    // Main studio light
    const key = new THREE.DirectionalLight(
        0xffffff,
        2.5
    );

    key.position.set(-3, 5, 4);
    targetScene.add(key);

    // Soft fill light
    const fill = new THREE.DirectionalLight(
        0xffffff,
        0.6
    );

    fill.position.set(4, 2, 2);
    targetScene.add(fill);

    // Rear highlight
    const rim = new THREE.DirectionalLight(
        0xffffff,
        1.8
    );

    rim.position.set(0, 4, -5);
    targetScene.add(rim);

}


addStudioLights(scene);

// =====================================
// SHOE GROUP
// =====================================

const shoeGroup = new THREE.Group();

scene.add(shoeGroup);

// =====================================
// TPU PREVIEW MATERIALS
// =====================================


const upperMaterial = new THREE.MeshStandardMaterial({
    color: 0xbcbcbc,
    roughness: 0.65,
    metalness: 0.0,
    flatShading: false
});

const soleMaterial = new THREE.MeshStandardMaterial({
    color: 0x484848,
    roughness: 0.85,
    metalness: 0.0,
    flatShading: false
});


// =====================================
// GLB LOADER
// =====================================

const thumbUpperMaterial = upperMaterial.clone();
const thumbSoleMaterial = soleMaterial.clone();
const loader = new GLTFLoader();

function getModelPath(type, number) {

    const id = String(number).padStart(2, '0');

    return `models/Standardized models/SOLUM_Standardized_GLB/${type}_${id}.glb`;

}

async function getModel(type, number) {

    const path = getModelPath(type, number);

    if (!modelCache.has(path)) {

        const pending = loader.loadAsync(path)
            .then(gltf => gltf.scene)
            .catch(error => {

                modelCache.delete(path);
                throw error;

            });

        modelCache.set(path, pending);

    }

    return await modelCache.get(path);

}

// =====================================
// APPLY MATERIAL
// =====================================

function applyMaterial(model, material) {

    model.traverse(child => {

        if (child.isMesh) {

            child.material = material;

        }

    });

}

// =====================================
// THUMBNAIL RENDERER
// =====================================

// A single offscreen renderer generates
// every thumbnail.

const thumbRenderer =
    new THREE.WebGLRenderer({

        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true

    });

thumbRenderer.setSize(256, 192);

thumbRenderer.setClearColor(
    0xffffff, 0
);

thumbRenderer.outputColorSpace =
    THREE.SRGBColorSpace;

thumbRenderer.toneMapping =
    THREE.ACESFilmicToneMapping;

const thumbScene = new THREE.Scene();

addStudioLights(thumbScene);

const thumbCamera =
    new THREE.OrthographicCamera(

        -1, 1,
        1, -1,
        0.01, 100

    );

// =====================================
// GENERATE GLB THUMBNAIL
// =====================================

async function generateThumbnail(type, number) {

    const key = `${type}_${number}`;

    if (thumbnailCache.has(key)) {

        return thumbnailCache.get(key);

    }

    const source = await getModel(type, number);

    const model = source.clone(true);

    const material = type === 'Upper'
        ? thumbUpperMaterial
        : thumbSoleMaterial;

    applyMaterial(model, material);

    // Center only the thumbnail copy.
    // The original model stays unchanged.

    const group = new THREE.Group();

    group.add(model);

    const box = new THREE.Box3()
        .setFromObject(group);

    const center = box.getCenter(
        new THREE.Vector3()
    );

    const size = box.getSize(
        new THREE.Vector3()
    );

    group.position.copy(center).negate();

    thumbScene.add(group);

    const maxDimension = Math.max(
        size.x,
        size.y,
        size.z
    );

    const aspect = 256 / 192;

    const halfHeight =
        maxDimension * 0.62;

    thumbCamera.left =
        -halfHeight * aspect;

    thumbCamera.right =
        halfHeight * aspect;

    thumbCamera.top = halfHeight;

    thumbCamera.bottom = -halfHeight;

    thumbCamera.position.set(
        maxDimension * 0.08,
        maxDimension * 0.22,
        maxDimension * 3
    );

    thumbCamera.lookAt(0, 0, 0);

    thumbCamera.updateProjectionMatrix();

    thumbRenderer.render(
        thumbScene,
        thumbCamera
    );

    const imageURL =
        thumbRenderer.domElement.toDataURL(
            'image/png'
        );

    thumbScene.remove(group);

    thumbnailCache.set(key, imageURL);

    return imageURL;

}

// =====================================
// LOAD UPPER
// =====================================

async function loadUpper(number) {

    const source = await getModel(
        'Upper', number
    );

    const model = source.clone(true);

    applyMaterial(model, upperMaterial);

    if (currentUpper) {

        shoeGroup.remove(currentUpper);
        releaseGeometry(currentUpper);

    }

    currentUpper = model;

    currentUpper.name = 'Shoe_Upper';

    shoeGroup.add(currentUpper);

    selectedUpper = number;
    prepareGeometry(model, true);
    deformModel(model, true);

}

// =====================================
// LOAD SOLE
// =====================================

async function loadSole(number) {

    const source = await getModel(
        'Sole', number
    );

    const model = source.clone(true);

    applyMaterial(model, soleMaterial);

    if (currentSole) {

        shoeGroup.remove(currentSole);
        releaseGeometry(currentSole);

    }

    currentSole = model;

    currentSole.name = 'Shoe_Sole';

    shoeGroup.add(currentSole);

    selectedSole = number;
    prepareGeometry(model, false);
    deformModel(model, false);

}

// =====================================
// CENTER MAIN SHOE
// =====================================

function centerShoe() {

    shoeGroup.position.set(0, 0, 0);

    shoeGroup.scale.setScalar(1);

    const box = new THREE.Box3()
        .setFromObject(shoeGroup);

    const center = box.getCenter(
        new THREE.Vector3()
    );

    const size = box.getSize(
        new THREE.Vector3()
    );

    const largestDimension = Math.max(
        size.x,
        size.y,
        size.z
    );

    if (largestDimension === 0) return;

    const scale = 2.6 / largestDimension;

    shoeGroup.scale.setScalar(scale);

    shoeGroup.position.copy(center)
        .multiplyScalar(-scale);

    controls.target.set(0, 0, 0);

    camera.position.set(0.4, 0.9, 4.2);

    controls.update();

}

// =====================================
// THUMBNAIL HIGHLIGHTING
// =====================================

function updateSelectedThumbnail() {

    const selected = activeSection === 'shape'
        ? selectedUpper
        : selectedSole;

    document.querySelectorAll('.thumbnail')
        .forEach(button => {

            const isSelected =
                Number(button.dataset.number)
                === selected;

            button.classList.toggle(
                'active', isSelected
            );

            button.setAttribute(
                'aria-pressed',
                String(isSelected)
            );

        });

}

// =====================================
// CREATE THUMBNAIL BUTTONS
// =====================================

let thumbnailRequest = 0;
let selectionBusy = false;

async function displayModelThumbnails(section) {

    const request = ++thumbnailRequest;

    activeSection = section;

    thumbnailList.innerHTML = '';

    if (section !== 'shape' &&
        section !== 'base') {

        thumbnailPanel.classList.add('hidden');

        return;

    }

    thumbnailPanel.classList.remove('hidden');

    const type = section === 'shape'
        ? 'Upper'
        : 'Sole';

    for (let i = 1; i <= MODEL_COUNT; i++) {

        const button =
            document.createElement('button');

        button.className = 'thumbnail';

        button.dataset.number = i;

        button.title = `${type} ${i}`;

        button.disabled = true;

        const image =
            document.createElement('img');

        image.alt = `${type} ${i}`;

        const label =
            document.createElement('span');

        label.textContent =
            String(i).padStart(2, '0');

        button.appendChild(image);

        button.appendChild(label);

        thumbnailList.appendChild(button);

        button.addEventListener(
            'click',
            async () => {

                if (!ready || selectionBusy || request !== thumbnailRequest) return;

                selectionBusy = true;

                try {

                    if (type === 'Upper') {

                        await loadUpper(i);

                    } else {

                        await loadSole(i);

                    }

                    if (request === thumbnailRequest) updateSelectedThumbnail();

                    loadingMessage.classList.add(
                        'hidden'
                    );

                } catch (error) {

                    console.error(error);

                    loadingMessage.textContent =
                        'Unable to load selected model.';

                    loadingMessage.classList.remove(
                        'hidden'
                    );

                } finally {

                    selectionBusy = false;

                }

            }
        );

        try {

            image.src = await generateThumbnail(
                type, i
            );

            if (request !== thumbnailRequest) {

                return;

            }

            button.disabled = false;

        } catch (error) {

            if (request !== thumbnailRequest) {

                return;

            }

            label.textContent = 'Unavailable';

            console.error(error);

        }

        updateSelectedThumbnail();

    }

    updateScrollArrows();

}

// =====================================
// NAVIGATION TABS
// =====================================

navButtons.forEach(button => {

    button.addEventListener('click', () => {

        if (!ready) return;

        navButtons.forEach(nav => {

            nav.classList.remove('active');

        });

        button.classList.add('active');

        displayThumbnails(button.dataset.section);

    });

});

// =====================================
// THUMBNAIL SCROLLING
// =====================================

scrollUp.addEventListener('click', () => {

    thumbnailList.scrollBy({

        top: -176,
        behavior: 'smooth'

    });

});

scrollDown.addEventListener('click', () => {

    thumbnailList.scrollBy({

        top: 176,
        behavior: 'smooth'

    });

});

function updateScrollArrows() {

    scrollUp.disabled =
        thumbnailList.scrollTop <= 1;

    scrollDown.disabled =

        thumbnailList.scrollTop +
        thumbnailList.clientHeight >=

        thumbnailList.scrollHeight - 1;

}

thumbnailList.addEventListener(
    'scroll',
    updateScrollArrows
);

new ResizeObserver(updateScrollArrows)
    .observe(thumbnailList);

// =====================================================
// SOLUM 03 — secondary controls and live preview
// =====================================================
const panelSchema = {
    shape: ['Style', 'Adjust'], base: ['Style', 'Lift', 'Look'],
    feel: ['Texture', 'Adjust'], bottom: ['Pattern', 'Adjust'],
    graphic: ['Color', 'Surface']
};
const sectionNames = {shape:'Shape',base:'Base',feel:'Feel',bottom:'Grip',graphic:'Finish'};
const settings = {
    height:50, frontRoom:50, opening:50,
    backLift:20, frontLift:35, supportCurve:50, sideFlare:30,
    texture:'None', textureSize:60, textureDepth:40, textureAngle:0,
    grip:'Clean', gripDepth:50, gripSpacing:40, gripAngle:0,
    upperColor:'#bcbcbc', soleColor:'#484848', upperFinish:'Flat', soleFinish:'Rough',
    finishTarget:'Upper'
};
const subTabs = Object.fromEntries(Object.entries(panelSchema).map(([key,v])=>[key,v[0]]));
const panelHeader = document.createElement('div');
panelHeader.className = 'panel-heading';
const panelTitle = document.createElement('h2');
const panelTabs = document.createElement('div');
panelTabs.className = 'panel-tabs';
panelHeader.append(panelTitle,panelTabs);
thumbnailPanel.prepend(panelHeader);

// All assets in the supplied standardized pack have identity mesh transforms,
// X = length, Y = height, Z = width. Shared changes use the same equation.
function prepareGeometry(model, isUpper) {
    model.traverse(mesh=>{
        if (!mesh.isMesh) return;
        mesh.geometry = mesh.geometry.clone();
        const p = mesh.geometry.attributes.position;
        mesh.userData.originalPositions = new Float32Array(p.array);
        const uv = new Float32Array(p.count*2);
        for(let i=0;i<p.count;i++) {
            const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
            uv[2*i]=(x+1)/2;
            uv[2*i+1]=isUpper ? (Math.atan2(y+0.30,z)/Math.PI/2+0.5) : (z+0.4)/0.8;
        }
        mesh.geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    });
}
function releaseGeometry(model) {
    model.traverse(mesh=>{if(mesh.isMesh && mesh.userData.originalPositions) mesh.geometry.dispose();});
}
function deformModel(model, isUpper) {
    if(!model) return;
    const back=(settings.backLift-20)/100*0.23;
    const front=(settings.frontLift-35)/100*0.18;
    const arch=(settings.supportCurve-50)/100*0.10;
    const flare=(settings.sideFlare-30)/100*0.30;
    const height=(settings.height-50)/100*0.35;
    const room=(settings.frontRoom-50)/100*0.30;
    const opening=(settings.opening-50)/100*0.25;
    model.traverse(mesh=>{
        const original=mesh.userData.originalPositions;
        if(!mesh.isMesh || !original) return;
        const g=mesh.geometry, p=g.attributes.position;
        for(let i=0;i<p.count;i++) {
            const x=original[3*i], y=original[3*i+1], z=original[3*i+2];
            const t=THREE.MathUtils.clamp((x+1)/2,0,1);
            const f=Math.pow(1-t,4), b=Math.pow(t,4);
            const a=Math.exp(-Math.pow((t-0.57)/0.19,2));
            // Apply identical base warp to both sides of the shared seam.
            let yy=y+front*f+back*b+arch*a;
            let zz=z*(1+flare*THREE.MathUtils.clamp((-y-0.10)/0.45,0,1));
            if(isUpper) {
                // The highest seam vertex is below -0.16; leave the seam fixed.
                const w=THREE.MathUtils.smoothstep(y,-0.15,0.15);
                yy+=height*Math.max(0,y+0.15)*w;
                zz*=1+w*(room*(1-t)*(1-t)+opening*Math.exp(-Math.pow((t-0.77)/0.23,2)));
            }
            p.setXYZ(i,x,yy,zz);
        }
        p.needsUpdate=true;
        g.computeVertexNormals();
        g.computeBoundingBox(); g.computeBoundingSphere();
    });
}
function updateGeometry(){deformModel(currentUpper,true);deformModel(currentSole,false);}

// Procedural bump maps are visual relief only, not manufacturing geometry.
function patternCanvas(pattern, grip=false) {
    const c=document.createElement('canvas'); c.width=c.height=256;
    const x=c.getContext('2d'); x.fillStyle='#808080'; x.fillRect(0,0,256,256);
    x.strokeStyle='#e0e0e0'; x.fillStyle='#e0e0e0'; x.lineWidth=12;
    if(pattern==='Stripe'||pattern==='Lines'){
        for(let i=32;i<256;i+=64){x.beginPath();x.moveTo(i,0);x.lineTo(i,256);x.stroke();}
    } else if(pattern==='Grid'){
        for(let i=32;i<256;i+=64){x.beginPath();x.moveTo(i,0);x.lineTo(i,256);x.moveTo(0,i);x.lineTo(256,i);x.stroke();}
    } else if(pattern==='Contour'){
        for(let i=0;i<=256;i+=64){x.beginPath();x.moveTo(0,i);x.bezierCurveTo(80,i-30,176,i+30,256,i);x.stroke();}
    } else if(pattern==='Dots'||pattern==='Cells'){
        for(let i=32;i<256;i+=64)for(let j=32;j<256;j+=64){x.beginPath();x.arc(i,j,pattern==='Dots'?15:23,0,Math.PI*2);if(pattern==='Dots')x.fill();else x.stroke();}
    } else if(pattern==='Zigzag'){
        for(let i=32;i<256;i+=64){x.beginPath();for(let j=0;j<=256;j+=32){const y=i+(j/32%2?16:-16);if(j===0)x.moveTo(j,y);else x.lineTo(j,y);}x.stroke();}
    }
    return c;
}
const bumpCache=new Map();
function applyBump(material, pattern, size, depth, angle, type){
    const none=pattern==='None'||pattern==='Clean';
    if(none){material.bumpMap=null;material.needsUpdate=true;return;}
    const key=type+pattern;
    if(!bumpCache.has(key)){
        const tex=new THREE.CanvasTexture(patternCanvas(pattern));
        tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.center.set(0.5,0.5);
        bumpCache.set(key,tex);
    }
    const tex=bumpCache.get(key);
    const repeat=1.5+(100-size)/100*7;
    tex.repeat.set(repeat,repeat*0.65);tex.rotation=angle*Math.PI/180;
    material.bumpMap=tex;material.bumpScale=depth/100*0.035;material.needsUpdate=true;
}
function updateAppearance(){
    upperMaterial.color.set(settings.upperColor);soleMaterial.color.set(settings.soleColor);
    const roughness={Flat:0.75,Shiny:0.22,Rough:0.98};
    upperMaterial.roughness=roughness[settings.upperFinish];soleMaterial.roughness=roughness[settings.soleFinish];
    applyBump(upperMaterial,settings.texture,settings.textureSize,settings.textureDepth,settings.textureAngle,'upper');
    applyBump(soleMaterial,settings.grip,settings.gripSpacing,settings.gripDepth,settings.gripAngle,'sole');
}
const make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
function heading(text){thumbnailList.append(make('p','control-caption',text));}
function note(text){thumbnailList.append(make('p','control-note',text));}
function rangeControl(label,key,min=0,max=100,geometry=false){
    const row=make('label','control-range'); const top=make('div','range-top');
    const value=make('span','range-value',settings[key]);top.append(make('span','',label),value);
    const input=make('input');input.type='range';input.min=min;input.max=max;input.value=settings[key];
    input.addEventListener('input',()=>{settings[key]=Number(input.value);value.textContent=input.value;if(!geometry)updateAppearance();});
    // Dense meshes: update geometry on release, rather than recalculating a million normals per pointer event.
    if(geometry)input.addEventListener('change',updateGeometry);
    row.append(top,input);thumbnailList.append(row);
}
function patternChoices(key,items){
    const grid=make('div','pattern-grid');
    for(const p of items){
        const b=make('button','pattern-choice');b.type='button';
        b.classList.toggle('chosen',settings[key]===p);
        const swatch=make('canvas','pattern-preview');swatch.width=256;swatch.height=256;
        swatch.getContext('2d').drawImage(patternCanvas(p),0,0);
        if(p==='None'||p==='Clean')swatch.style.opacity='.25';
        b.append(swatch,make('span','',p));
        b.onclick=()=>{settings[key]=p;updateAppearance();renderControls();};grid.append(b);
    }
    thumbnailList.append(grid);
}
function colorControls(target){
    const key=target==='Upper'?'upperColor':'soleColor';heading('Color');
    const row=make('div','color-row');
    for(const [name,c] of [['Chalk','#e5e3dd'],['Black','#222222'],['Stone','#95816c'],['Sand','#bca57a'],['Slate','#586b79'],['Lavender','#a79aab'],['Gray','#bcbcbc'],['Charcoal','#484848']]){
        const b=make('button','color-choice');b.type='button';b.style.background=c;b.title=name;b.setAttribute('aria-label',name);b.classList.toggle('chosen',settings[key]===c);b.onclick=()=>{settings[key]=c;updateAppearance();renderControls();};row.append(b);
    } thumbnailList.append(row);
}
function finishControls(target){
    const key=target==='Upper'?'upperFinish':'soleFinish';heading('Finish');const row=make('div','pill-row');
    for(const f of ['Flat','Shiny','Rough']){const b=make('button','control-pill',f);b.classList.toggle('chosen',settings[key]===f);b.onclick=()=>{settings[key]=f;updateAppearance();renderControls();};row.append(b);}thumbnailList.append(row);
}
function renderControls(){
    ++thumbnailRequest;thumbnailList.replaceChildren();thumbnailList.scrollTop=0;
    const tab=subTabs[activeSection];
    panelTitle.textContent=sectionNames[activeSection].toUpperCase();panelTabs.replaceChildren();
    for(const t of panelSchema[activeSection]){const b=make('button','panel-tab',t);b.classList.toggle('chosen',t===tab);b.onclick=()=>{subTabs[activeSection]=t;renderControls();};panelTabs.append(b);}
    thumbnailPanel.classList.remove('hidden');
    const models=tab==='Style';
    thumbnailPanel.classList.toggle('model-mode',models);
    scrollUp.hidden=scrollDown.hidden=!models;
    if(models){displayModelThumbnails(activeSection);return;}
    if(activeSection==='shape'){
        heading('Adjust form');rangeControl('Height','height',0,100,true);rangeControl('Room at front','frontRoom',0,100,true);rangeControl('Opening','opening',0,100,true);note('Release sliders to update the 3D form.');
    }else if(activeSection==='base'&&tab==='Lift'){
        heading('Adjust');rangeControl('Back lift','backLift',0,100,true);rangeControl('Front lift','frontLift',0,100,true);rangeControl('Support curve','supportCurve',0,100,true);rangeControl('Side flare','sideFlare',0,100,true);note('Release sliders to update the shoe.');
    }else if(activeSection==='base'){finishControls('Base');colorControls('Base');}
    else if(activeSection==='feel'){
        if(tab==='Texture'){heading('Pick a texture');patternChoices('texture',['None','Contour','Grid','Cells','Stripe']);}
        else{heading('Fine-tune');rangeControl('Size','textureSize');rangeControl('How deep','textureDepth');rangeControl('Angle','textureAngle',0,180);}
        note('Visual texture preview.');
    }else if(activeSection==='bottom'){
        if(tab==='Pattern'){heading('Pick a pattern');patternChoices('grip',['Clean','Lines','Grid','Dots','Zigzag']);}
        else{heading('Fine-tune');rangeControl('Depth','gripDepth');rangeControl('Spacing','gripSpacing');rangeControl('Angle','gripAngle',0,180);}
        note('Visual base pattern; traction is not simulated.');
    }else{
        heading('Apply to');const row=make('div','pill-row');for(const t of ['Upper','Base']){const b=make('button','control-pill',t==='Upper'?'Shape':t);b.classList.toggle('chosen',settings.finishTarget===t);b.onclick=()=>{settings.finishTarget=t;renderControls();};row.append(b);}thumbnailList.append(row);
        if(tab==='Color')colorControls(settings.finishTarget);else finishControls(settings.finishTarget);
    }
}
function displayThumbnails(section){activeSection=section;renderControls();}

// =====================================
// INITIALIZE CONFIGURATOR
// =====================================

async function initialize() {

    try {

        await Promise.all([

            loadUpper(1),
            loadSole(1)

        ]);

        centerShoe();

        ready = true;

        loadingMessage.classList.add('hidden');

        await displayThumbnails('shape');

        console.log('SOLUM initialized');

    } catch (error) {

        loadingMessage.textContent =
            'Unable to load models. Check the models folder.';

        console.error(
            'SOLUM initialization failed:',
            error
        );

    }

}

// =====================================
// RESPONSIVE VIEWPORT
// =====================================

const resizeObserver =
    new ResizeObserver(() => {

        const width = viewport.clientWidth;

        const height = viewport.clientHeight;

        if (!width || !height) return;

        camera.aspect = width / height;

        camera.updateProjectionMatrix();

        renderer.setSize(width, height);

    });

resizeObserver.observe(viewport);

// =====================================
// ANIMATION LOOP
// =====================================

function animate() {

    requestAnimationFrame(animate);

    controls.update();

    renderer.render(scene, camera);

}

animate();

initialize();
