import { GuidancePattern, GuidancePatternAttributes, GuidancePatternGuidancePatternTypeEnum } from "../baseEntities"
import { TAGS } from "../baseEntities/constants"
import { registerEntityClass } from "../classRegistry"
import { ISOXMLManager } from "../ISOXMLManager"
import { Entity, XMLElement } from "../types"
import {
    MultiLineString as TurfMultiLineString
} from "@turf/turf"

export class ExtendedGuidancePattern extends GuidancePattern {
    public tag = TAGS.GuidancePattern

    constructor(attributes: GuidancePatternAttributes, isoxmlManager: ISOXMLManager) {
        super(attributes, isoxmlManager)
    }

    static async fromXML(xml: XMLElement, isoxmlManager: ISOXMLManager, internalId: string): Promise<Entity> {
        const entity = await GuidancePattern
            .fromXML(xml, isoxmlManager, internalId, ExtendedGuidancePattern) as ExtendedGuidancePattern

        const lineStringsLength = entity.attributes.LineString?.length
        if (lineStringsLength != 1) {
            isoxmlManager.addWarning(
                `[${internalId}] GuidancePattern should contain one LineString element (has ${lineStringsLength})`
            )
            return entity
        }

        const lineString = entity.attributes.LineString.at(0)
        const points = lineString.attributes.Point ?? []
        const type = entity.attributes.GuidancePatternType

        const assureNumPoints = (minAmount) => {
            if (points.length < minAmount) {
                isoxmlManager.addWarning(`\
                    [${internalId}] GuidancePattern of type ${type} \
                    requires at least ${minAmount} point(s) in its LineString \
                    (has {${points.length} point(s))`)
            }
        }

        switch (type) {
            case GuidancePatternGuidancePatternTypeEnum.AB:
            case GuidancePatternGuidancePatternTypeEnum.Curve:
            case GuidancePatternGuidancePatternTypeEnum.Spiral:
                assureNumPoints(2)
                break
            case GuidancePatternGuidancePatternTypeEnum.A:
                if (entity.attributes.GuidancePatternHeading == undefined) {
                    isoxmlManager.addWarning(
                        `[${internalId}] GuidancePattern of type A+ is invalid without a heading defined`
                    )
                }
                assureNumPoints(1)
                break
            case GuidancePatternGuidancePatternTypeEnum.Pivot:
                assureNumPoints(1)
                break
            default:
                break
        }

        return entity
    }

    static toGeoJSON(guidancePattern: GuidancePattern): TurfMultiLineString {

    }
}

registerEntityClass('main', TAGS.GuidancePattern, ExtendedGuidancePattern)