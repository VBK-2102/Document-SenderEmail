// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract DocRegistry {
    struct Document {
        address sender;
        bytes32 receiverHash; // keccak256(lowercase email or identifier)
        bytes32 docHash;      // keccak256(file bytes)
        uint256 timestamp;
    }

    mapping(bytes32 => Document) public documents;

    event DocumentStored(address indexed sender, bytes32 indexed receiverHash, bytes32 indexed docHash, uint256 timestamp);

    function storeDocument(bytes32 receiverHash, bytes32 docHash) external {
        documents[docHash] = Document({
            sender: msg.sender,
            receiverHash: receiverHash,
            docHash: docHash,
            timestamp: block.timestamp
        });
        emit DocumentStored(msg.sender, receiverHash, docHash, block.timestamp);
    }

    function verifyDocument(bytes32 docHash) external view returns (bool) {
        return documents[docHash].docHash == docHash;
    }

    function getDocument(bytes32 docHash) external view returns (address, bytes32, bytes32, uint256) {
        Document memory d = documents[docHash];
        return (d.sender, d.receiverHash, d.docHash, d.timestamp);
    }
}
