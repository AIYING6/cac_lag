"""Formation roles and types (adapted from CAC formation_role.py)."""

from enum import IntEnum


class FormationRole(IntEnum):
    FREE = 0
    LEADER = 1
    WINGMAN = 2
    ELEMENT_LEAD = 3
    SECTION_LEAD = 4

    @classmethod
    def from_string(cls, name: str) -> "FormationRole":
        if name is None:
            return cls.FREE
        name_upper = str(name).upper().replace("-", "_").replace(" ", "_")
        for member in cls:
            if member.name == name_upper:
                return member
        aliases = {
            "LEAD": cls.LEADER,
            "FLIGHT_LEAD": cls.LEADER,
            "WING": cls.WINGMAN,
            "FOLLOWER": cls.WINGMAN,
            "ELEMENT": cls.ELEMENT_LEAD,
            "SECTION": cls.SECTION_LEAD,
            "NONE": cls.FREE,
        }
        return aliases.get(name_upper, cls.FREE)

    @property
    def is_leader(self) -> bool:
        return self in (FormationRole.LEADER, FormationRole.ELEMENT_LEAD, FormationRole.SECTION_LEAD)


class FormationType(IntEnum):
    LINE_ABREAST = 1
    LINE_ASTERN = 2
    ECHELON_LEFT = 3
    ECHELON_RIGHT = 4
    FINGER_FOUR = 5
    SPREAD = 6
    COMBAT_SPREAD = 7
    TRAIL = 8
    WEDGE = 9

    @classmethod
    def from_string(cls, name: str) -> "FormationType":
        if name is None:
            return cls.FINGER_FOUR
        name_upper = str(name).upper().replace("-", "_").replace(" ", "_")
        for member in cls:
            if member.name == name_upper:
                return member
        aliases = {
            "ABREAST": cls.LINE_ABREAST,
            "ASTERN": cls.LINE_ASTERN,
            "ECHELON": cls.ECHELON_RIGHT,
            "FINGER": cls.FINGER_FOUR,
            "FOUR": cls.FINGER_FOUR,
        }
        return aliases.get(name_upper, cls.FINGER_FOUR)
