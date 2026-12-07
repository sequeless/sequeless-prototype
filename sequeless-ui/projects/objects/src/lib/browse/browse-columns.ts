import {
  queryCapabilities,
  type PropertyResponse,
  type TypeDetailResponse,
} from '@sequeless/core-api';

/** Non-hidden properties, by `order` ascending (null last), ties broken by name. */
export function visibleColumns(type: TypeDetailResponse): PropertyResponse[] {
  return type.properties
    .filter((p) => !p.hidden)
    .slice()
    .sort((a, b) => {
      const aOrder = a.order ?? Number.POSITIVE_INFINITY;
      const bOrder = b.order ?? Number.POSITIVE_INFINITY;
      if (aOrder !== bOrder) {
        return aOrder < bOrder ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });
}

/** Names of the properties queryCapabilities reports as facetable. */
export function facetableProperties(type: TypeDetailResponse): string[] {
  return type.properties.filter((p) => queryCapabilities(p).facetable).map((p) => p.name);
}
