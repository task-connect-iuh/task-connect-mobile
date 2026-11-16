import { VIETMAP_RASTER_TILE_URL } from '../../utils/vietmapTiles'
import { colors } from '../../theme/tokens'

/**
 * Trang HTML MapLibre (raster VietMap) dung chung cho LiveTaskerMap va DirectionsModal: ghim diem den, 1 cham vi tri
 * di dong va tuyen duong. RN dieu khien qua injectJavaScript: window.setDot(lat, lng) dat/di chuyen cham,
 * window.setRoute(coords, fit) ve lai tuyen va (neu fit) canh ban do vua khung tuyen. Bao 'loaded'/'error' qua postMessage.
 */
export function buildRouteMapHtml(destLat: number, destLng: number, dotColor: string = colors.teal500) {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<script src='https://unpkg.com/maplibre-gl@3.6.2/dist/maplibre-gl.js'></script>
<link href='https://unpkg.com/maplibre-gl@3.6.2/dist/maplibre-gl.css' rel='stylesheet'/>
<style>
*{margin:0;padding:0;box-sizing:border-box}body,html{width:100%;height:100%;overflow:hidden}#map{position:absolute;inset:0}
.dest{width:22px;height:22px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${colors.teal600};border:3px solid ${colors.white}}
.dot{width:18px;height:18px;border-radius:50%;background:${dotColor};border:3px solid ${colors.white};box-shadow:0 0 0 1px ${colors.border}}
</style></head><body><div id="map"></div><script>
var post=function(o){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(o))};
try{
var dest=[${destLng},${destLat}];
var map=new maplibregl.Map({container:'map',style:{version:8,sources:{vm:{type:'raster',tiles:['${VIETMAP_RASTER_TILE_URL}'],tileSize:256,maxzoom:19}},layers:[{id:'vm',type:'raster',source:'vm'}]},center:dest,zoom:14,attributionControl:false});
var el=document.createElement('div');el.className='dest';
new maplibregl.Marker({element:el,anchor:'bottom'}).setLngLat(dest).addTo(map);
var dot=null,fitted=false;
window.setDot=function(lat,lng){var p=[lng,lat];
 if(!dot){var t=document.createElement('div');t.className='dot';dot=new maplibregl.Marker({element:t,anchor:'center'}).setLngLat(p).addTo(map)}else{dot.setLngLat(p)}
 if(!fitted){fitted=true;map.fitBounds([p,dest],{padding:48,maxZoom:15})}};
window.setRoute=function(coords,fit){var g={type:'Feature',properties:{},geometry:{type:'LineString',coordinates:coords}};
 var s=map.getSource('route');if(s){s.setData(g)}else{map.addSource('route',{type:'geojson',data:g});
 map.addLayer({id:'route-line',type:'line',source:'route',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'${colors.teal500}','line-width':5}})}
 if(fit&&coords.length>0){var b=coords.reduce(function(acc,c){return acc.extend(c)},new maplibregl.LngLatBounds(coords[0],coords[0]));map.fitBounds(b,{padding:56,maxZoom:16})}};
map.on('load',function(){post({type:'loaded'})});
map.on('error',function(e){post({type:'error',message:(e&&e.error&&e.error.message)||'Map error'})});
}catch(e){post({type:'error',message:e.message})}
</script></body></html>`
}
