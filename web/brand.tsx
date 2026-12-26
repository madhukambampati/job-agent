import React from "react";

export function Brand({company}:{company:string}) {
  const initials = (company.match(/[\p{L}\p{N}]+/gu) ?? []).slice(0,2).map(word => Array.from(word)[0]).join('').toUpperCase() || '•';
  const tone = Array.from(company).reduce((n, letter) => n + letter.charCodeAt(0), 0) % 6;
  return <span className={'company-icon tone-' + tone} aria-hidden="true">{initials}</span>;
}
