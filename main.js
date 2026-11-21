let data, map, mapDisplay;

let cities = [
    {
        name: "Brisbane",
        location: [-27.4705, 153.0260]
    },
    {
        name: "Sydney",
        location: [-33.8623, 151.2077]
    },
    {
        name: "Melbourne",
        location: [-37.8136, 144.9631]
    },
    {
        name: "Perth",
        location: [-31.9514, 115.8617]
    }
];

let mapDisplays = [
    {
        name: "official",
        legendTitle: "GTFS routes",
        legendSubtitle: "Official colors",
        colorScale: false,
        init: () => {},
        routeStyleFunction: (route) => {
            return {color: "#"+route.color, weight: 4, opacity: 0.1, smoothFactor: 1.5};
        },
    },
    {
        name: "trains",
        legendTitle: "Trains",
        legendSubtitle: "Train routes",
        colorScale: false,
        init: () => {},
        routeStyleFunction: (route) => {
            if(route.type != 2 && route.type != 0) return null;
            return {color: "#"+route.color, weight: 4, opacity: 0.1, smoothFactor: 1};
        },
    },
    {
        name: "route-numbers",
        legendTitle: "Bus routes",
        legendSubtitle: "Color indicates route number",
        colorScale: true,
        controls: `
            <p id="route-number-minmax-container">
                Include route numbers
                <input class="route-number-minmax-input" id="route-number-min-input" type="number" min="0" value="100">
                to
                <input class="route-number-minmax-input" id="route-number-max-input" type="number" min="0" value="600">
            </p>
        `,
        init: () => {
            let updateScale = () => {
                let min = Number.parseInt(document.getElementById("route-number-min-input").value);
                let max = Number.parseInt(document.getElementById("route-number-max-input").value);
                
                document.getElementById("color-scale").style.backgroundImage = `linear-gradient(to right in hsl,
                    hsl(${0}, 100%, 50%)  ${mapRange(min, min, max, 0, 100)}%,
                    hsl(${165}, 100%, 50%)   ${mapRange((min + max) / 2, min, max, 0, 100)}%,
                    hsl(${330}, 100%, 50%)  ${mapRange(max, min, max, 0, 100)}%
                )`;

                document.getElementById("color-scale-labels").innerHTML = "";
                for(let i = min; i <= max; i+= (max-min < 600 ? 100 : 200)){
                    document.getElementById("color-scale-labels").innerHTML += 
                        `<span style="left: ${mapRange(i, min, max, 0, 100)}%">${i}</span>`
                }
                
                redrawMap();
            };
            updateScale();
            document.getElementById("route-number-minmax-container").addEventListener("change", updateScale);
        },
        routeStyleFunction: (route) => {
            if(!(route.type == 3 || route.type[0] == 7)) return null;

            let routeNumber = Number.parseInt(route.shortName);
            if(isNaN(routeNumber)) return null;

            let min = Number.parseInt(document.getElementById("route-number-min-input").value);
            let max = Number.parseInt(document.getElementById("route-number-max-input").value);

            if(routeNumber > max || routeNumber < min) return null;

            let color = hslToHex(mapRange(routeNumber, min, max, 0, 330),100,50);
            return {color, weight: 4, opacity: 0.5, smoothFactor: 1.5};
        }
    }
];


window.addEventListener("load", async () => {
    let initialLoad = createLoadingMessage("<p>Loading...</p><p>This may take a while</p>");

    let city = cities.filter(c => c.name.toLowerCase() == (localStorage.city || "brisbane").toLowerCase())[0];
    
    map = L.map("map").setView(city.location, 11.5);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        preferCanvas: true
    }).addTo(map);


    let basemapSelect = document.getElementById("basemap-select");
    let updateBasemap = () => {
        if(basemapSelect.value == 1){
            document.body.classList.remove("dark-theme");
        }
        else{
            document.body.classList.add("dark-theme");
        }

        document.querySelectorAll(".leaflet-layer").forEach(t => t.style.filter = `brightness(${basemapSelect.value})`);
    }
    basemapSelect.addEventListener("change", (e) => {
        localStorage.basemap = e.target.value;
        updateBasemap();
    });
    basemapSelect.value = localStorage.basemap || 0;
    updateBasemap();

    let citySelect = document.getElementById("city-select");
    citySelect.innerHTML = "";
    cities.forEach(c => citySelect.innerHTML += `<option value="${c.name}">${c.name}</option>`);
    citySelect.addEventListener("change", (e) => {
        localStorage.city = e.target.value;
        window.location.reload();
    });
    citySelect.value = city.name;


    data = await (await fetch(city.name.toLocaleLowerCase()+".json")).json();

    let mapDisplaySelect = document.getElementById("map-display-select");
    mapDisplaySelect.addEventListener("change", (e) => {
        localStorage.mapDisplay = e.target.value;
        updateMapDisplay();
    });
    mapDisplaySelect.value = localStorage.mapDisplay || "route-numbers";
    updateMapDisplay();

    initialLoad.complete();
    document.getElementById("legend").style.opacity = 1;
});

function addRoute(route, options){
    let polylines = [];
    for(let shape of route.shapes){
        polylines.push(L.polyline(shape.points, options).bindPopup(`<p>${route.shortName} ${route.longName}</p>`).addTo(map));
    }

    route.mapLines = new L.FeatureGroup(polylines);
    
    route.mapLines.show = (newStyle) => {
        if(newStyle){
            for(let polyline of polylines){
                polyline.setStyle(newStyle);
            }
        }
        if(!map.hasLayer(route.mapLines)) route.mapLines.addTo(map);
    }

    route.mapLines.hide = () => {
        route.mapLines.removeFrom(map);
    }

    route.mapLines.addTo(map);
}

function updateMapDisplay(){
    mapDisplay = mapDisplays.filter(d => d.name == document.getElementById("map-display-select").value)[0];

    document.getElementById("legend-title").innerHTML = mapDisplay.legendTitle;
    document.getElementById("legend-subtitle").innerHTML = mapDisplay.legendSubtitle;

    document.getElementById("map-display-controls").innerHTML = mapDisplay.controls || "";

    redrawMap(mapDisplay);

    mapDisplay.init();
    document.getElementById("color-scale-container").style.display = mapDisplay.colorScale ? "block" : "none";
}

function redrawMap() {
    for(let route of data){
        let style = mapDisplay.routeStyleFunction(route);
        if(!route.mapLines){
            if(style) addRoute(route, style);
            continue;
        }

        style ? route.mapLines.show(style) : route.mapLines.hide();
    }
}