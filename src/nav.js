export const go = (...parts) => { location.hash = '#/' + parts.map(encodeURIComponent).join('/'); };
