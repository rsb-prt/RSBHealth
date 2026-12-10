<script lang="ts">
  import { onMount } from 'svelte';
  import type { RouteRow } from '../../lib/db';

  /** Mapa da rota com Leaflet + OpenStreetMap (sem chave de API). Carregado só quando aberto. */
  let { route }: { route: RouteRow } = $props();
  let el: HTMLDivElement;
  let erro = $state('');

  onMount(() => {
    let map: import('leaflet').Map | undefined;
    (async () => {
      try {
        const L = (await import('leaflet')).default;
        await import('leaflet/dist/leaflet.css');
        const ll: [number, number][] = [];
        for (let i = 0; i < route.pts.length; i += 4) ll.push([route.pts[i], route.pts[i + 1]]);
        map = L.map(el, { zoomControl: true, attributionControl: true });
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        }).addTo(map);
        const line = L.polyline(ll, { color: '#0f766e', weight: 4, opacity: 0.9 }).addTo(map);
        L.circleMarker(ll[0], { radius: 7, color: '#fff', weight: 2, fillColor: '#15803d', fillOpacity: 1 }).bindTooltip('Início').addTo(map);
        L.circleMarker(ll[ll.length - 1], { radius: 7, color: '#fff', weight: 2, fillColor: '#b91c1c', fillOpacity: 1 }).bindTooltip('Fim').addTo(map);
        map.fitBounds(line.getBounds(), { padding: [16, 16] });
      } catch (e) {
        erro = 'Não consegui abrir o mapa: ' + (e instanceof Error ? e.message : String(e));
      }
    })();
    return () => map?.remove();
  });
</script>

<div bind:this={el} style="height:340px;border-radius:10px;overflow:hidden;background:var(--line)"></div>
{#if erro}<p class="error">{erro}</p>{/if}
<p class="small muted">
  O traçado fica salvo neste aparelho; o fundo do mapa vem do OpenStreetMap e precisa de internet (as áreas já vistas ficam em cache).
  Ao abrir o mapa, o servidor do OSM recebe a região exibida, não o treino.
</p>
