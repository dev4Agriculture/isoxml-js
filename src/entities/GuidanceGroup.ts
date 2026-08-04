import { GuidanceGroup, GuidanceGroupAttributes } from "../baseEntities"
import { TAGS } from "../baseEntities/constants"
import { registerEntityClass } from "../classRegistry"
import { ISOXMLManager } from "../ISOXMLManager"
import { Entity, XMLElement } from "../types"
import {
    MultiLineString as TurfMultiLineString
} from "@turf/helpers"
import { ExtendedGuidancePattern } from "./GuidancePattern"
import { ExtendedPolygon } from "./Polygon"

export class ExtendedGuidanceGroup extends GuidanceGroup {
    public tag = TAGS.GuidanceGroup

    constructor(attributes: GuidanceGroupAttributes, isoxmlManager: ISOXMLManager) {
        super(attributes, isoxmlManager)
    }

    static fromXML(xml: XMLElement, isoxmlManager: ISOXMLManager, internalId: string): Promise<Entity> {
        return GuidanceGroup.fromXML(xml, isoxmlManager, internalId, ExtendedGuidanceGroup)
    }

    static toGeoJSON(guidanceGroup: GuidanceGroup): TurfMultiLineString {
        const geoJSON: TurfMultiLineString = {
            type: 'MultiLineString',
            coordinates: []
        }

        const guidancePatterns = guidanceGroup.attributes.GuidancePattern ?? []
        for (let i = 0; i < guidancePatterns.length; ++i) {
            const patternGeoJSON = ExtendedGuidancePattern.toGeoJSON(guidancePatterns[i])
            geoJSON.coordinates.push(...patternGeoJSON.coordinates)
        }

        const boundaryPolygon = ExtendedPolygon.toGeoJSON(guidanceGroup.attributes.BoundaryPolygon)
        return boundaryPolygon
            ? ExtendedPolygon.clipLinesAtBoundary(geoJSON, boundaryPolygon)
            : geoJSON
    }
}

registerEntityClass('main', TAGS.GuidanceGroup, ExtendedGuidanceGroup)
