/** JSON contract exported by David's Laravel /api/v1 endpoints. */
export interface ApiDocument {
  id: string;
  name: string;
  url: string;
  mimeType: string;
}

export interface ApiComponent {
  componentId: string;
  parentId: string | null;
  nodeIndex: number;
  primitiveIndex: number | null;
  nodeName: string;
  name: string;
  description: string | null;
  documents: ApiDocument[];
  /** Derived from parentId by the frontend parser. */
  depth: number;
}

export interface ApiModelSummary {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  fileUrl: string;
  updatedAt: string | null;
}

export interface ApiVariantOption {
  label: string;
  componentId: string;
  isDefault: boolean;
}

export interface ApiVariantGroup {
  slotComponentId: string;
  slotName: string;
  options: ApiVariantOption[];
}

export interface ApiModel extends ApiModelSummary {
  components: ApiComponent[];
  variants: ApiVariantGroup[];
}

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
