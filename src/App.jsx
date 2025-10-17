import React, { useState, useEffect } from "react";
import { DISCOGS_TOKEN } from "./config";

function exportToCSV(collection) {
  if (!collection || collection.length === 0) {
    alert("La collection est vide.");
    return;
  }
  const rows = collection.map((a) => ({
    Titre: a.title,
    Artiste: a.artist,
    Année: a.year || "",
    Label: a.label || "",
    Barcode: a.barcode || "",
    Lien: a.resource_url || "",
  }));

  const header = Object.keys(rows[0]).join(",");
  const csv = [
    header,
    ...rows.map((r) =>
      Object.values(r)
        .map((v) => "\"" + (v || "").toString().replace(/"/g, '""') + "\"")
        .join(",")
    ),
  ].join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", "collection_vinyles.csv");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// helper: clear cached responses for data cache
async function clearDataCache() {
  if ('caches' in window) {
    const keys = await caches.keys();
    for (const k of keys) {
      if (k.startsWith('vinyls-data-cache')) {
        await caches.delete(k);
      }
    }
    alert('Cache de données supprimé.');
  } else {
    alert('Caches API non disponible dans ce navigateur.');
  }
}

export default function App() {
  const [tab, setTab] = useState("search"); // 'search' or 'collection' or 'settings'
  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [collection, setCollection] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem("vinyls") || "[]");
    setCollection(saved);
    function onOnline(){ setOnline(true); }
    function onOffline(){ setOnline(false); }
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return ()=>{
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    }
  }, []);

  const searchAlbum = async () => {
    if (!search.trim()) {
      alert("Tape le nom d'un album ou d'un artiste puis clique sur Rechercher.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        "https://api.discogs.com/database/search?q=" + encodeURIComponent(search) + "&type=release&token=" + DISCOGS_TOKEN
      );
      const data = await res.json();
      setResults(data.results || []);
      setTab("search");
    } catch (err) {
      console.error(err);
      alert("Erreur lors de la recherche. Vérifie ta connexion ou ton token Discogs.");
    } finally {
      setLoading(false);
    }
  };

  const fetchFull = async (resource_url) => {
    try {
      const res = await fetch(resource_url);
      const full = await res.json();
      // cache the album details into localStorage for offline use
      try {
        const saved = JSON.parse(localStorage.getItem("vinyls_details") || "{}");
        saved[resource_url] = full;
        localStorage.setItem("vinyls_details", JSON.stringify(saved));
      } catch(e){ console.warn('Impossible de sauvegarder details', e); }
      return full;
    } catch (err) {
      console.error(err);
      // try to load from localStorage if offline
      try {
        const saved = JSON.parse(localStorage.getItem("vinyls_details") || "{}");
        if (saved[resource_url]) return saved[resource_url];
      } catch(e){}
      return null;
    }
  };

  const addToCollection = async (album) => {
    setLoading(true);
    const full = await fetchFull(album.resource_url);
    setLoading(false);
    if (!full) {
      alert("Impossible de récupérer les détails de l'album.");
      return;
    }

    const vinyl = {
      id: album.id,
      title: full.title,
      artist: full.artists_sort || album.title,
      year: full.year,
      label: (full.labels && full.labels[0]) ? full.labels[0].name : "",
      cover: (full.images && full.images[0]) ? full.images[0].uri : album.cover_image,
      tracklist: full.tracklist ? full.tracklist.map(function(t){ return t.position + " - " + t.title; }) : [],
      barcode: (full.identifiers || []).find(function(i){ return i.type === "Barcode"; }) ? (full.identifiers.find(function(i){ return i.type === "Barcode"; })).value : "",
      resource_url: full.resource_url,
    };

    if (!collection.some(function(a){ return a.id === vinyl.id; })) {
      var newCollection = collection.concat([vinyl]);
      setCollection(newCollection);
      localStorage.setItem("vinyls", JSON.stringify(newCollection));
      alert("Album ajouté à la collection !");
      setTab("collection");
    } else {
      alert("Cet album est déjà dans la collection.");
      setTab("collection");
    }
  };

  const removeFromCollection = (id) => {
    if (!confirm("Supprimer cet album de la collection ?")) return;
    var newCollection = collection.filter(function(a){ return a.id !== id; });
    setCollection(newCollection);
    localStorage.setItem("vinyls", JSON.stringify(newCollection));
    setSelected(null);
  };

  return (
    React.createElement('div', { className: 'mobile-container' },
      React.createElement('div', { className: 'header' },
        React.createElement('div', { className: 'status' + (online ? ' online' : ' offline') }, online ? 'En ligne' : 'Hors ligne'),
        React.createElement('div', { className: 'title' }, 'Vinyls'),
        React.createElement('div', { className: 'spacer' })
      ),

      React.createElement('div', { className: 'top-tabs' },
        React.createElement('button', { className: tab === 'search' ? 'tab active' : 'tab', onClick: function(){ setTab('search'); } }, 'Recherche'),
        React.createElement('button', { className: tab === 'collection' ? 'tab active' : 'tab', onClick: function(){ setTab('collection'); } }, 'Collection'),
        React.createElement('button', { className: tab === 'settings' ? 'tab active' : 'tab', onClick: function(){ setTab('settings'); } }, 'Paramètres')
      ),

      React.createElement('div', { className: 'view-wrap' },
        React.createElement('div', { className: 'view search-view ' + (tab === 'search' ? 'enter' : 'exit') },
          React.createElement('div', { className: 'searchbar' },
            React.createElement('input', { value: search, onChange: function(e){ setSearch(e.target.value); }, placeholder: 'Rechercher album ou artiste' }),
            React.createElement('button', { onClick: searchAlbum, className: 'search-btn' }, loading ? '...' : 'Rechercher')
          ),
          React.createElement('section', { className: 'results' },
            React.createElement('h2', null, 'Résultats'),
            React.createElement('div', { className: 'grid small-covers' },
              results.map(function(r){
                return React.createElement('article', { key: r.id, className: 'card' },
                  React.createElement('img', { src: r.cover_image, alt: r.title }),
                  React.createElement('div', { className: 'meta' },
                    React.createElement('div', { className: 'title' }, r.title),
                    React.createElement('div', { className: 'actions' },
                      React.createElement('button', { onClick: function(){ addToCollection(r); } }, 'Ajouter'),
                      React.createElement('button', { onClick: async function(){ var full = await fetchFull(r.resource_url); if(!full) return alert('Impossible de charger la tracklist.'); alert('Tracklist:\\n' + (full.tracklist ? full.tracklist.map(function(t){ return t.position + ' - ' + t.title; }).join('\\n') : 'Aucune')); } }, 'Voir')
                    )
                  )
                );
              })
            ),
            results.length === 0 && React.createElement('p', { className: 'muted' }, 'Aucun résultat — essaie une autre recherche.')
          )
        ),

        React.createElement('div', { className: 'view collection-view ' + (tab === 'collection' ? 'enter' : 'exit') },
          React.createElement('section', { className: 'collection' },
            React.createElement('h2', null, 'Ma collection'),
            React.createElement('div', { className: 'grid small-covers' },
              collection.map(function(a){
                return React.createElement('article', { key: a.id, className: 'card small' + (selected && selected.id === a.id ? ' selected' : ''), onClick: function(){ setSelected(a); } },
                  React.createElement('img', { src: a.cover, alt: a.title }),
                  React.createElement('div', { className: 'meta' },
                    React.createElement('div', { className: 'title' }, a.title),
                    React.createElement('button', { className: 'remove', onClick: function(e){ e.stopPropagation(); removeFromCollection(a.id); } }, 'Suppr')
                  )
                );
              })
            ),
            collection.length === 0 && React.createElement('p', { className: 'muted' }, 'Ta collection est vide.')
          )
        ),

        React.createElement('div', { className: 'view settings-view ' + (tab === 'settings' ? 'enter' : 'exit') },
          React.createElement('section', { className: 'settings' },
            React.createElement('h2', null, 'Paramètres'),
            React.createElement('p', null, 'Token Discogs (pré-rempli):'),
            React.createElement('code', null, DISCOGS_TOKEN),
            React.createElement('div', { style: { marginTop: 12 } },
              React.createElement('button', { onClick: function(){ if(confirm('Effacer la collection locale ?')){ localStorage.removeItem('vinyls'); localStorage.removeItem('vinyls_details'); setCollection([]); alert('Collection supprimée.'); } } }, 'Vider la collection locale'),
              React.createElement('button', { style: { marginLeft: 8 }, onClick: function(){ clearDataCache(); } }, 'Vider le cache offline')
            ),
            React.createElement('p', { style: { marginTop: 12, opacity: 0.8 } }, 'Version: 1.0.3 - PWA offline avancée')
          )
        )
      ),

      selected && React.createElement('div', { className: 'modal', onClick: function(){ setSelected(null); } },
        React.createElement('div', { className: 'modal-content', onClick: function(e){ e.stopPropagation(); } },
          React.createElement('button', { className: 'close', onClick: function(){ setSelected(null); } }, '✕'),
          React.createElement('h3', null, selected.title),
          React.createElement('p', null, React.createElement('strong', null, 'Artiste :'), ' ', selected.artist),
          React.createElement('p', null, React.createElement('strong', null, 'Année :'), ' ', selected.year),
          React.createElement('p', null, React.createElement('strong', null, 'Label :'), ' ', selected.label),
          React.createElement('p', null, React.createElement('strong', null, 'Barcode :'), ' ', selected.barcode),
          React.createElement('img', { src: selected.cover, alt: selected.title, className: 'big-cover' }),
          React.createElement('h4', null, 'Tracklist'),
          React.createElement('ul', null, selected.tracklist.map(function(t,i){ return React.createElement('li', { key: i }, t); }))
        )
      )
    )
  );
}
