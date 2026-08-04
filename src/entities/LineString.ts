import {
    LineString,
    LineStringAttributes,
    LineStringLineStringTypeEnum,
    Point,
    PointPointTypeEnum
} from "../baseEntities"
import { TAGS } from "../baseEntities/constants"
import { registerEntityClass } from "../classRegistry"
import { ISOXMLManager } from "../ISOXMLManager"
import { Entity, XMLElement } from "../types"
import {
    LineString as TurfLineString,
    bbox as turfBbox
} from "@turf/turf"

export class ExtendedLineString extends LineString {
    public tag = TAGS.LineString

    constructor(attributes: LineStringAttributes, isoxmlManager: ISOXMLManager) {
        super(attributes, isoxmlManager)
    }

    static fromXML(xml: XMLElement, isoxmlManager: ISOXMLManager, internalId: string): Promise<Entity> {
        return LineString.fromXML(xml, isoxmlManager, internalId, ExtendedLineString)
    }

    toCoordinatesArray(): [number, number][] {
        return this.attributes.Point.map(point => [point.attributes.PointEast, point.attributes.PointNorth])
    }

    static fromGeoJSONCoordinates(
        coordinates: number[][],
        isoxmlManager: ISOXMLManager,
        type: LineStringLineStringTypeEnum
    ): ExtendedLineString {
        return new ExtendedLineString({
            LineStringType: type,
            Point: coordinates.map(c => new Point({
                PointType: PointPointTypeEnum.Other,
                PointNorth: c[1],
                PointEast: c[0],
                ...c[2] != undefined && {PointUp: c[2] / 1000},
            }, isoxmlManager))
        }, isoxmlManager)
    }

    static toGeoJSON(lineString: LineString): TurfLineString {
        if (lineString.attributes.Point?.length < 2) {
            return null
        }

        const geoJSON: TurfLineString = {
            type: 'LineString',
            coordinates: lineString.attributes.Point.map(point => [
                    point.attributes.PointEast,
                    point.attributes.PointNorth
                ].concat(point.attributes.PointUp ? [point.attributes.PointUp * 1000] : []))
        }

        geoJSON.bbox = turfBbox(geoJSON)

        return geoJSON
    }
}

registerEntityClass('main', TAGS.LineString, ExtendedLineString)