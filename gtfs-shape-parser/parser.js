import fs from "fs";
import papa from "papaparse";
import {parseCsv} from "./util.js";

let log = console.log;//() => {};

export default async function parseGtfsShapes(inputFolder, outputFile, shapeStep = 1){
    log("parsing "+inputFolder);

    log("loading CSVs...");

    let routes = await parseCsv(inputFolder+"/routes.txt");
    let trips = await parseCsv(inputFolder+"/trips.txt");
    //let stopTimes = await parseCsv(inputFolder+"/stop_times.txt");

    let parsedRoutes = {};

    log("compiling routes...");
    for(let route of routes.data) {
        parsedRoutes[route.route_id] = {
            shortName: route.route_short_name,
            longName: route.route_long_name,
            type: route.route_type,
            color: route.route_color,
            textColor: route.route_text_color,
            shapes: []
        };
    }

    log("compiling trips...");

    let addedShapeIds = [];

    for(let trip of trips.data) {
        if(parsedRoutes[trip.route_id]){
            if(addedShapeIds.includes(trip.shape_id)) continue;
            let tripData = {
                tripId: trip.trip_id,
                id: trip.shape_id,
                points: []
            };
            parsedRoutes[trip.route_id].shapes.push(tripData);            
            addedShapeIds.push(trip.shape_id);
        }
    }

    log("removing redundant routes...");

    for(let routeId in parsedRoutes){
        if(parsedRoutes[routeId].shapes.length == 0){
            delete parsedRoutes[routeId];
        }
    }

    log("adding shapes...");

    let currentShapeId;
    let currentShape = null;

    let step = 0;

    await new Promise((resolve, reject) => 
        papa.parse(fs.createReadStream(inputFolder+"/shapes.txt", "utf8"), {
            header: true,
            transformHeader: header => header.trim(),
            step(row) {
                if(++step % shapeStep != 0) return;
                let pt = row.data;
                if(pt.shape_id != currentShapeId){
                    currentShape = null;
                    for(let route of Object.values(parsedRoutes)){
                        for(let shape of route.shapes){
                            if(shape.id == pt.shape_id){
                                currentShape = shape;
                            }
                        }
                    }
                }

                currentShapeId = pt.shape_id;

                if(currentShape) currentShape.points.push([Number.parseFloat(pt.shape_pt_lat), Number.parseFloat(pt.shape_pt_lon)]);
            },
            complete(results) {
                resolve();
            },
            error(e) {
                reject(e);
            }
    }));

    let parsedRouteArray = [];

    for(let routeId in parsedRoutes){
        parsedRouteArray.push({id: routeId, ...parsedRoutes[routeId]});
    }

    if(outputFile){
        log("writing to output...");
        fs.writeFileSync(outputFile, JSON.stringify(parsedRouteArray));
    }

    console.log(parsedRouteArray.length);

    return parsedRouteArray;
}